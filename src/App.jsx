import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, PAGE_SIZE, PERIODS, normalize, timeAgo, useStoredState } from './lib.js';
import { MoonIcon, SearchIcon, SunIcon } from './Icons.jsx';
import { Card, Hero } from './Cards.jsx';
import Reader from './Reader.jsx';

const DATA_URL = `${import.meta.env.BASE_URL}data/feed.json`;
const hashId = () => (location.hash.startsWith('#a-') ? location.hash.slice(3) : null);

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  // Filtres
  const [view, setView] = useState('all'); // all | unread | favs
  const [category, setCategory] = useState('all');
  const [sourceId, setSourceId] = useState('');
  const [period, setPeriod] = useStoredState('vt:period', '7j');
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);

  // Préférences et données perso (navigateur)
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

  // Article ouvert (dans l'URL : le bouton retour du téléphone ferme la lecture)
  const [openId, setOpenId] = useState(hashId);
  const pushedRef = useRef(false);

  const searchRef = useRef(null);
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

  useEffect(() => setVisible(PAGE_SIZE), [view, category, sourceId, period, query]);

  const items = data?.items ?? [];
  const periodMs = PERIODS.find((p) => p.id === period)?.ms ?? Infinity;
  const inPeriod = useMemo(() => items.filter((it) => now - new Date(it.date).getTime() <= periodMs), [items, now, periodMs]);
  const favList = useMemo(() => Object.values(favs), [favs]);
  const unreadCount = useMemo(() => inPeriod.filter((it) => !readSet.has(it.id)).length, [inPeriod, readSet]);

  const counts = useMemo(() => {
    const c = { all: inPeriod.length };
    for (const it of inPeriod) c[it.category] = (c[it.category] ?? 0) + 1;
    return c;
  }, [inPeriod]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    const base = view === 'favs' ? favList : inPeriod;
    return base
      .filter((it) => view !== 'unread' || !readSet.has(it.id))
      .filter((it) => category === 'all' || it.category === category)
      .filter((it) => !sourceId || it.sourceId === sourceId)
      .filter(
        (it) =>
          !q ||
          normalize(`${it.title} ${it.titleFr ?? ''} ${it.summary} ${it.summaryFr ?? ''} ${it.source} ${CATEGORIES[it.category]?.label ?? ''}`).includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [view, favList, inPeriod, readSet, category, sourceId, query]);

  // "À la une" : l'article le plus récent avec image + 3 suivants
  const showHero = view === 'all' && !query && filtered.length > 6;
  const heroMain = showHero ? filtered.find((it) => it.image) ?? filtered[0] : null;
  const heroSide = showHero ? filtered.filter((it) => it !== heroMain).slice(0, 3) : [];
  const heroIds = new Set([heroMain, ...heroSide].filter(Boolean).map((it) => it.id));
  const rest = filtered.filter((it) => !heroIds.has(it.id));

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
  const markAllRead = () => setReadIds((ids) => [...new Set([...filtered.map((it) => it.id), ...ids])].slice(0, 4000));

  // Lecture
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

  const idx = openItem ? filtered.findIndex((it) => it.id === openItem.id) : -1;
  const prev = idx > 0 ? filtered[idx - 1] : null;
  const next = idx >= 0 && idx < filtered.length - 1 ? filtered[idx + 1] : null;

  const sources = data?.sources ?? [];
  const cardProps = (it) => ({
    item: it,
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

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <a className="brand" href="./" onClick={(e) => { e.preventDefault(); setView('all'); setCategory('all'); setSourceId(''); setQuery(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="brand-mark" aria-hidden>V</span>
            <span className="brand-name">Veille<span>.</span></span>
          </a>

          <label className="search">
            <SearchIcon />
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un sujet, une techno…" aria-label="Rechercher" />
            {query ? (
              <button className="search-clear" onClick={() => setQuery('')} aria-label="Effacer">×</button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>

          <div className="header-actions">
            <div className="switch" role="group" aria-label="Langue">
              <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')} title="Articles traduits en français">FR</button>
              <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')} title="Version originale">VO</button>
            </div>
            <button className="icon-btn" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Thème clair' : 'Thème sombre'}>
              {isDark ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>

        <nav className="filters">
          <div className="filters-inner">
            <div className="tabs" role="tablist">
              <Tab on={view === 'all'} onClick={() => setView('all')}>À la une</Tab>
              <Tab on={view === 'unread'} onClick={() => setView('unread')} count={unreadCount}>Non lus</Tab>
              <Tab on={view === 'favs'} onClick={() => setView('favs')} count={favList.length}>Favoris</Tab>
            </div>
            <span className="sep" aria-hidden />
            <div className="pills">
              <Pill on={category === 'all'} onClick={() => setCategory('all')}>Tout <small>{counts.all ?? 0}</small></Pill>
              {Object.entries(CATEGORIES).map(([id, c]) => (
                <Pill key={id} on={category === id} color={c.color} onClick={() => setCategory(category === id ? 'all' : id)}>
                  {c.label} <small>{counts[id] ?? 0}</small>
                </Pill>
              ))}
            </div>
            <div className="selects">
              <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} aria-label="Source">
                <option value="">Toutes les sources</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.ok ? '' : ' (hors ligne)'}</option>
                ))}
              </select>
              <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Période">
                {PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
          </div>
        </nav>
      </header>

      <main className="main">
        {data?.demo && <p className="notice">Données de démonstration : lance <code>npm run fetch</code> pour charger les vrais articles.</p>}
        {error && <Empty title="Impossible de charger les articles" text={`(${error}) Vérifie que public/data/feed.json existe.`} />}
        {!data && !error && <Skeleton />}

        {heroMain && <Hero main={heroMain} side={heroSide} cardProps={cardProps} />}

        {data && (
          <div className="section-head">
            <h2>{view === 'favs' ? 'Tes favoris' : view === 'unread' ? 'À lire' : query ? `Résultats pour « ${query} »` : heroMain ? 'Derniers articles' : 'Articles'}</h2>
            <span className="muted">{filtered.length} article{filtered.length > 1 ? 's' : ''}</span>
            {filtered.length > 0 && view !== 'favs' && (
              <button className="text-btn" onClick={markAllRead}>Tout marquer comme lu</button>
            )}
          </div>
        )}

        {data && !filtered.length && (
          <Empty
            title={view === 'favs' ? 'Aucun favori pour le moment' : view === 'unread' ? 'Tout est lu' : 'Aucun article'}
            text={view === 'favs' ? 'Ajoute des articles avec l’étoile pour les retrouver ici.' : view === 'unread' ? 'Bravo, tu es à jour.' : 'Essaie une autre période ou un autre filtre.'}
          />
        )}

        <div className="grid">
          {rest.slice(0, visible).map((it) => (
            <Card key={it.id} {...cardProps(it)} />
          ))}
        </div>

        {visible < rest.length && (
          <button className="load-more" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
            Afficher plus d’articles
          </button>
        )}
      </main>

      {data && (
        <footer className="footer">
          Mis à jour {timeAgo(data.generatedAt, now)} · {sources.filter((s) => s.ok).length}/{sources.length} sources · traductions automatiques
        </footer>
      )}

      {openItem && (
        <Reader
          item={openItem}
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

function Tab({ on, onClick, count, children }) {
  return (
    <button role="tab" aria-selected={on} className={`tab ${on ? 'on' : ''}`} onClick={onClick}>
      {children}
      {count > 0 && <span className="tab-count">{count}</span>}
    </button>
  );
}

function Pill({ on, onClick, color, children }) {
  return (
    <button className={`pill ${on ? 'on' : ''}`} onClick={onClick} style={color ? { '--c': color } : undefined}>
      {color && <i className="pill-dot" />}
      {children}
    </button>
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
