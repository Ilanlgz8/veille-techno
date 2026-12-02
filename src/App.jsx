import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, PAGE_SIZE, PERIODS, gradient, normalize, timeAgo, useStoredState } from './lib.js';
import { ArrowRight, HomeIcon, InboxIcon, MoonIcon, SearchIcon, StarIcon, SunIcon, TopicIcon } from './Icons.jsx';
import { Bento, Card } from './Cards.jsx';
import Reader from './Reader.jsx';

const DATA_URL = `${import.meta.env.BASE_URL}data/feed.json`;
const hashId = () => (location.hash.startsWith('#a-') ? location.hash.slice(3) : null);
const TOPICS = Object.entries(CATEGORIES);

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  // section : 'home' | 'unread' | 'favs' | id d'un sujet
  const [section, setSection] = useState('home');
  const [sourceId, setSourceId] = useState('');
  const [period, setPeriod] = useStoredState('vt:period', '7j');
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const [lang, setLang] = useStoredState('vt:lang', 'fr');
  const [theme, setTheme] = useStoredState('vt:theme', 'auto');
  const [readIds, setReadIds] = useStoredState('vt:read', []);
  const [favs, setFavs] = useStoredState('vt:favs', {});
  const [prevVisit] = useState(() => {
    try {
      return Number(localStorage.getItem('vt:lastVisit')) || 0;
    } catch {
      return 0;
    }
  });

  const [openId, setOpenId] = useState(hashId);
  const pushedRef = useRef(false);
  const searchRef = useRef(null);
  const mainRef = useRef(null);
  const readSet = useMemo(() => new Set(readIds), [readIds]);

  useEffect(() => {
    fetch(DATA_URL, { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
    try {
      localStorage.setItem('vt:lastVisit', String(Date.now()));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onPop = () => setOpenId(hashId());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (openId) return;
      if (e.key === '/' && document.activeElement !== searchRef.current) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setQuery('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [section, sourceId, period, query]);

  const go = (s) => {
    setSection(s);
    setQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------- Données filtrées ----------
  const items = data?.items ?? [];
  const sources = data?.sources ?? [];
  const siteOf = useMemo(() => Object.fromEntries(sources.map((s) => [s.id, s.site])), [sources]);
  const periodMs = PERIODS.find((p) => p.id === period)?.ms ?? Infinity;
  const favList = useMemo(() => Object.values(favs).sort((a, b) => b.date.localeCompare(a.date)), [favs]);

  const pool = useMemo(
    () =>
      items
        .filter((it) => now - new Date(it.date).getTime() <= periodMs)
        .filter((it) => !sourceId || it.sourceId === sourceId),
    [items, now, periodMs, sourceId]
  );

  const counts = useMemo(() => {
    const c = { home: pool.length, unread: 0 };
    for (const it of pool) {
      c[it.category] = (c[it.category] ?? 0) + 1;
      if (!readSet.has(it.id)) c.unread++;
    }
    return c;
  }, [pool, readSet]);

  const list = useMemo(() => {
    const q = normalize(query.trim());
    let base = section === 'favs' ? favList : pool;
    if (section === 'unread') base = base.filter((it) => !readSet.has(it.id));
    if (CATEGORIES[section]) base = base.filter((it) => it.category === section);
    if (q) {
      base = base.filter((it) =>
        normalize(`${it.title} ${it.titleFr ?? ''} ${it.summary} ${it.summaryFr ?? ''} ${it.source} ${CATEGORIES[it.category]?.label ?? ''}`).includes(q)
      );
    }
    return base;
  }, [section, favList, pool, readSet, query]);

  // ---------- Actions ----------
  const markRead = useCallback((id) => setReadIds((ids) => (ids.includes(id) ? ids : [id, ...ids].slice(0, 4000))), [setReadIds]);
  const toggleRead = useCallback(
    (id) => setReadIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids].slice(0, 4000))),
    [setReadIds]
  );
  const toggleFav = useCallback(
    (item) =>
      setFavs((f) => {
        const next = { ...f };
        if (next[item.id]) delete next[item.id];
        else next[item.id] = item;
        return next;
      }),
    [setFavs]
  );
  const markAllRead = () => setReadIds((ids) => [...new Set([...list.map((it) => it.id), ...ids])].slice(0, 4000));

  // ---------- Lecture ----------
  const allById = useMemo(() => {
    const m = new Map(items.map((it) => [it.id, it]));
    for (const f of favList) if (!m.has(f.id)) m.set(f.id, f);
    return m;
  }, [items, favList]);
  const openItem = openId ? allById.get(openId) : null;

  const open = useCallback(
    (item) => {
      markRead(item.id);
      if (hashId()) history.replaceState(null, '', `#a-${item.id}`);
      else {
        history.pushState(null, '', `#a-${item.id}`);
        pushedRef.current = true;
      }
      setOpenId(item.id);
    },
    [markRead]
  );
  const close = useCallback(() => {
    if (pushedRef.current) {
      pushedRef.current = false;
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      setOpenId(null);
    }
  }, []);

  const idx = openItem ? list.findIndex((it) => it.id === openItem.id) : -1;
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;

  const props = (it) => ({
    item: it,
    site: siteOf[it.sourceId],
    now,
    lang,
    isRead: readSet.has(it.id),
    isFav: Boolean(favs[it.id]),
    isNew: prevVisit > 0 && new Date(it.date).getTime() > prevVisit,
    onOpen: open,
    onToggleRead: toggleRead,
    onToggleFav: toggleFav,
  });

  const isDark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const topic = CATEGORIES[section];
  const withImage = (arr) => [...arr.filter((it) => it.image), ...arr.filter((it) => !it.image)];

  // ---------- Contenu de la page ----------
  let content;
  if (error) content = <Empty title="Impossible de charger les articles" text={`(${error})`} />;
  else if (!data) content = <Skeleton />;
  else if (query) {
    content = <Grid title={`Résultats pour « ${query} »`} list={list} props={props} visible={visible} setVisible={setVisible} />;
  } else if (section === 'home') {
    content = (
      <>
        <Bento items={withImage(pool).slice(0, 5)} props={props} />
        {TOPICS.map(([id, c]) => {
          const row = pool.filter((it) => it.category === id);
          if (!row.length) return null;
          return (
            <section key={id} className="topic-row">
              <div className="row-head">
                <span className="row-icon" style={{ background: gradient(c) }}>
                  <TopicIcon name={c.icon} />
                </span>
                <h2>{c.title}</h2>
                <button className="see-all" onClick={() => go(id)}>
                  Voir les {row.length} <ArrowRight />
                </button>
              </div>
              <div className="rail">
                {withImage(row.slice(0, 8)).slice(0, 4).map((it) => (
                  <Card key={it.id} {...props(it)} />
                ))}
              </div>
            </section>
          );
        })}
      </>
    );
  } else if (topic) {
    const top = withImage(list).slice(0, 5);
    const topIds = new Set(top.map((it) => it.id));
    content = (
      <>
        <Bento items={top} props={props} />
        <Grid title="Tous les articles" list={list.filter((it) => !topIds.has(it.id))} props={props} visible={visible} setVisible={setVisible} />
      </>
    );
  } else {
    content = (
      <Grid
        title={section === 'favs' ? 'Tes favoris' : 'À lire'}
        list={list}
        props={props}
        visible={visible}
        setVisible={setVisible}
        empty={
          section === 'favs'
            ? ['Aucun favori pour le moment', 'Ajoute des articles avec l’étoile pour les retrouver ici.']
            : ['Tout est lu', 'Bravo, tu es à jour.']
        }
      />
    );
  }

  const hero = topic
    ? { title: topic.title, desc: topic.desc, bg: gradient(topic, 120), icon: topic.icon }
    : section === 'unread'
      ? { title: 'Non lus', desc: 'Les articles que tu n’as pas encore ouverts.', bg: 'linear-gradient(120deg,#0ea5e9,#6366f1)', icon: null }
      : section === 'favs'
        ? { title: 'Favoris', desc: 'Les articles que tu as mis de côté.', bg: 'linear-gradient(120deg,#f59e0b,#ef4444)', icon: null }
        : null;

  return (
    <div className="shell">
      {/* ---------- Barre latérale ---------- */}
      <aside className="sidebar">
        <button className="logo" onClick={() => go('home')}>
          <span className="logo-mark">V</span>
          <span className="logo-text">Veille</span>
        </button>

        <nav className="nav">
          <NavItem on={section === 'home'} onClick={() => go('home')} icon={<HomeIcon />} label="Accueil" count={counts.home} />
          <NavItem on={section === 'unread'} onClick={() => go('unread')} icon={<InboxIcon />} label="Non lus" count={counts.unread} />
          <NavItem on={section === 'favs'} onClick={() => go('favs')} icon={<StarIcon />} label="Favoris" count={favList.length} />

          <p className="nav-label">Sujets</p>
          {TOPICS.map(([id, c]) => (
            <NavItem
              key={id}
              on={section === id}
              onClick={() => go(id)}
              icon={<TopicIcon name={c.icon} />}
              label={c.label}
              count={counts[id] ?? 0}
              color={c}
            />
          ))}
        </nav>

        <div className="side-bottom">
          <label className="field">
            <span>Source</span>
            <select value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              <option value="">Toutes</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.ok ? '' : ' (hors ligne)'}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Période</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </label>
          {data && <p className="sync">Mis à jour {timeAgo(data.generatedAt, now)}</p>}
        </div>
      </aside>

      {/* ---------- Colonne principale ---------- */}
      <div className="main" ref={mainRef}>
        <header className="topbar">
          <button className="logo mobile-only" onClick={() => go('home')}>
            <span className="logo-mark">V</span>
          </button>
          <label className="search">
            <SearchIcon />
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un sujet, une techno, une source…" aria-label="Rechercher" />
            {query ? <button className="clear" onClick={() => setQuery('')} aria-label="Effacer">×</button> : <kbd>/</kbd>}
          </label>
          <div className="seg" role="group" aria-label="Langue">
            <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')} title="Articles traduits">FR</button>
            <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')} title="Version originale">VO</button>
          </div>
          <button className="round" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Thème clair' : 'Thème sombre'}>
            {isDark ? <SunIcon /> : <MoonIcon />}
          </button>
        </header>

        {/* Sujets en haut sur mobile */}
        <div className="topic-strip mobile-only">
          <StripBtn on={section === 'home'} onClick={() => go('home')}>Accueil</StripBtn>
          {TOPICS.map(([id, c]) => (
            <StripBtn key={id} on={section === id} onClick={() => go(id)} c={c}>
              <TopicIcon name={c.icon} /> {c.label}
            </StripBtn>
          ))}
          <StripBtn on={section === 'unread'} onClick={() => go('unread')}>Non lus</StripBtn>
          <StripBtn on={section === 'favs'} onClick={() => go('favs')}>Favoris</StripBtn>
        </div>

        <main className="content">
          {!query && section === 'home' && data && (
            <div className="greeting">
              <h1>{greeting()}</h1>
              <p>
                {counts.unread} article{counts.unread > 1 ? 's' : ''} non lu{counts.unread > 1 ? 's' : ''} ·{' '}
                {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
            </div>
          )}

          {!query && hero && (
            <div className="banner" style={{ background: hero.bg }}>
              {hero.icon && <TopicIcon name={hero.icon} className="banner-icon" />}
              <div>
                <h1>{hero.title}</h1>
                <p>{hero.desc}</p>
              </div>
              <div className="banner-side">
                <strong>{list.length}</strong>
                <span>article{list.length > 1 ? 's' : ''}</span>
                {list.length > 0 && section !== 'favs' && (
                  <button onClick={markAllRead}>Tout marquer comme lu</button>
                )}
              </div>
            </div>
          )}

          {content}
        </main>
      </div>

      {openItem && (
        <Reader
          item={openItem}
          site={siteOf[openItem.sourceId]}
          lang={lang}
          setLang={setLang}
          isFav={Boolean(favs[openItem.id])}
          onToggleFav={toggleFav}
          onClose={close}
          prev={prev}
          next={next}
          onNavigate={open}
        />
      )}
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
}

function NavItem({ on, onClick, icon, label, count, color }) {
  return (
    <button className={`nav-item ${on ? 'on' : ''}`} onClick={onClick} style={color ? { '--from': color.from, '--to': color.to } : undefined}>
      <span className={`nav-icon ${color ? 'tinted' : ''}`}>{icon}</span>
      <span className="nav-text">{label}</span>
      {count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

function StripBtn({ on, onClick, c, children }) {
  return (
    <button className={`strip-btn ${on ? 'on' : ''}`} onClick={onClick} style={on && c ? { background: gradient(c), color: '#fff', borderColor: 'transparent' } : undefined}>
      {children}
    </button>
  );
}

function Grid({ title, list, props, visible, setVisible, empty }) {
  return (
    <section>
      <div className="grid-head">
        <h2>{title}</h2>
        <span>{list.length}</span>
      </div>
      {!list.length ? (
        <Empty title={empty?.[0] ?? 'Aucun article'} text={empty?.[1] ?? 'Essaie une autre période ou un autre filtre.'} />
      ) : (
        <>
          <div className="grid">
            {list.slice(0, visible).map((it) => (
              <Card key={it.id} {...props(it)} />
            ))}
          </div>
          {visible < list.length && (
            <button className="more" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              Afficher plus d’articles
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Empty({ title, text }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="card skeleton">
          <div className="sk-img" />
          <div className="sk-line" />
          <div className="sk-line short" />
        </div>
      ))}
    </div>
  );
}
