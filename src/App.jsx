import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, PERIODS, PAGE_SIZE, normalize, timeAgo, useStoredState } from './lib.js';

const DATA_URL = `${import.meta.env.BASE_URL}data/feed.json`;

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  // Filtres
  const [view, setView] = useState('all'); // all | unread | favs
  const [category, setCategory] = useState('all');
  const [sourceId, setSourceId] = useState(null);
  const [period, setPeriod] = useStoredState('vt:period', '7j');
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useStoredState('vt:layout', 'grid');
  const [lang, setLang] = useStoredState('vt:lang', 'fr'); // fr = traduction, vo = version originale
  const [visible, setVisible] = useState(PAGE_SIZE);

  // Données perso (navigateur)
  const [readIds, setReadIds] = useStoredState('vt:read', []);
  const [favs, setFavs] = useStoredState('vt:favs', {});
  const [prevVisit] = useState(() => {
    try {
      return Number(localStorage.getItem('vt:lastVisit')) || 0;
    } catch {
      return 0;
    }
  });

  const searchRef = useRef(null);
  const readSet = useMemo(() => new Set(readIds), [readIds]);

  // Chargement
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

  // Horloge des "il y a X min"
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Raccourcis clavier : "/" pour chercher, Échap pour effacer
  useEffect(() => {
    const onKey = (e) => {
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
  }, []);

  // Retour en haut de liste quand un filtre change
  useEffect(() => setVisible(PAGE_SIZE), [view, category, sourceId, period, query]);

  const items = data?.items ?? [];
  const periodMs = PERIODS.find((p) => p.id === period)?.ms ?? Infinity;

  const inPeriod = useMemo(
    () => items.filter((it) => now - new Date(it.date).getTime() <= periodMs),
    [items, now, periodMs]
  );

  const counts = useMemo(() => {
    const c = { all: inPeriod.length };
    for (const it of inPeriod) c[it.category] = (c[it.category] ?? 0) + 1;
    return c;
  }, [inPeriod]);

  const unreadCount = useMemo(() => inPeriod.filter((it) => !readSet.has(it.id)).length, [inPeriod, readSet]);
  const favList = useMemo(() => Object.values(favs), [favs]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    const base = view === 'favs' ? favList : inPeriod;
    return base
      .filter((it) => view !== 'unread' || !readSet.has(it.id))
      .filter((it) => category === 'all' || it.category === category)
      .filter((it) => !sourceId || it.sourceId === sourceId)
      .filter((it) => !q || normalize(
            `${it.title} ${it.summary} ${it.titleFr ?? ''} ${it.summaryFr ?? ''} ${it.source} ${CATEGORIES[it.category]?.label ?? ''}`
          ).includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [view, favList, inPeriod, readSet, category, sourceId, query]);

  const markRead = useCallback(
    (id) => setReadIds((ids) => (ids.includes(id) ? ids : [id, ...ids].slice(0, 4000))),
    [setReadIds]
  );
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
  const markAllRead = () =>
    setReadIds((ids) => [...new Set([...filtered.map((it) => it.id), ...ids])].slice(0, 4000));

  const sources = data?.sources ?? [];
  const okSources = sources.filter((s) => s.ok).length;
  const activeSource = sources.find((s) => s.id === sourceId);

  return (
    <div className="app">
      <div className="bg-grid" aria-hidden />
      <div className="bg-glow" aria-hidden />

      <header className="topbar">
        <div className="brand">
          <span className="logo">
            VEILLE<span className="slash">//</span>TECH
          </span>
          <span className="status">
            <span className={`pulse ${error ? 'err' : ''}`} />
            {error
              ? 'Hors ligne'
              : data
                ? `Sync ${timeAgo(data.generatedAt, now)}`
                : 'Connexion…'}
          </span>
        </div>

        <div className="search">
          <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un sujet, une techno, une source…"
            aria-label="Rechercher"
          />
          <kbd>/</kbd>
        </div>

        <Clock />
      </header>

      {data?.demo && (
        <div className="demo-banner">
          ◆ Données de démonstration — lance <code>npm run fetch</code> ou la GitHub Action pour charger les vrais articles.
        </div>
      )}

      <section className="stats">
        <Stat label="Articles" value={inPeriod.length} hint={`sur ${PERIODS.find((p) => p.id === period)?.label}`} />
        <Stat label="Non lus" value={unreadCount} accent="#3ef2ff" />
        <Stat label="Favoris" value={favList.length} accent="#a78bfa" />
        <Stat
          label="Sources"
          value={`${okSources}/${sources.length}`}
          accent={okSources === sources.length ? '#4ade80' : '#fbbf24'}
          hint="en ligne"
        />
      </section>

      <div className="layout">
        <aside className="sidebar">
          <Panel title="Vue">
            <NavBtn active={view === 'all'} onClick={() => setView('all')} label="Tout" count={inPeriod.length} />
            <NavBtn active={view === 'unread'} onClick={() => setView('unread')} label="Non lus" count={unreadCount} />
            <NavBtn active={view === 'favs'} onClick={() => setView('favs')} label="Favoris" count={favList.length} />
          </Panel>

          <Panel title="Catégories">
            <NavBtn active={category === 'all'} onClick={() => setCategory('all')} label="Toutes" count={counts.all} />
            {Object.entries(CATEGORIES).map(([id, c]) => (
              <NavBtn
                key={id}
                active={category === id}
                onClick={() => setCategory(id)}
                label={c.label}
                color={c.color}
                count={counts[id] ?? 0}
              />
            ))}
          </Panel>

          <Panel title="Sources" className="sources-panel">
            {sources.map((s) => (
              <button
                key={s.id}
                className={`source-row ${sourceId === s.id ? 'active' : ''}`}
                onClick={() => setSourceId(sourceId === s.id ? null : s.id)}
                title={s.ok ? s.site : 'Flux indisponible lors de la dernière synchro'}
              >
                <span className="dot" style={{ background: s.ok ? CATEGORIES[s.category]?.color : '#ef4444' }} />
                <span className="source-name">{s.name}</span>
                <span className="muted">{s.ok ? s.count : 'off'}</span>
              </button>
            ))}
          </Panel>
        </aside>

        <main className="feed">
          <div className="toolbar">
            <div className="segmented" role="tablist" aria-label="Période">
              {PERIODS.map((p) => (
                <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>
                  {p.label}
                </button>
              ))}
            </div>

            {activeSource && (
              <button className="chip" onClick={() => setSourceId(null)}>
                {activeSource.name} ✕
              </button>
            )}

            <span className="result-count">
              {filtered.length} résultat{filtered.length > 1 ? 's' : ''}
            </span>

            <div className="toolbar-right">
              <button className="ghost" onClick={markAllRead} disabled={!filtered.length}>
                ✓ Tout marquer lu
              </button>
              <div className="segmented small" aria-label="Langue">
                <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')} title="Articles traduits en français">
                  FR
                </button>
                <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')} title="Version originale">
                  VO
                </button>
              </div>
              <div className="segmented small" aria-label="Affichage">
                <button className={layout === 'grid' ? 'on' : ''} onClick={() => setLayout('grid')} title="Grille">
                  ▦
                </button>
                <button className={layout === 'list' ? 'on' : ''} onClick={() => setLayout('list')} title="Liste">
                  ☰
                </button>
              </div>
            </div>
          </div>

          {error && <Empty title="Impossible de charger les articles" text={`(${error}) Vérifie que public/data/feed.json existe.`} />}
          {!data && !error && <Skeletons />}
          {data && !filtered.length && (
            <Empty
              title="Rien à afficher"
              text={view === 'favs' ? 'Ajoute des articles en favoris avec ★.' : 'Essaie une autre période ou un autre filtre.'}
            />
          )}

          <div className={`cards ${layout}`}>
            {filtered.slice(0, visible).map((it, i) => (
              <Card
                key={it.id}
                item={it}
                index={i}
                now={now}
                lang={lang}
                isRead={readSet.has(it.id)}
                isFav={Boolean(favs[it.id])}
                isNew={prevVisit > 0 && new Date(it.date).getTime() > prevVisit}
                onOpen={markRead}
                onToggleRead={toggleRead}
                onToggleFav={toggleFav}
              />
            ))}
          </div>

          {visible < filtered.length && (
            <button className="load-more" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              Charger plus <span className="muted">({filtered.length - visible} restants)</span>
            </button>
          )}
        </main>
      </div>
    </div>
  );
}

function Card({ item, index, now, lang, isRead, isFav, isNew, onOpen, onToggleRead, onToggleFav }) {
  const cat = CATEGORIES[item.category] ?? CATEGORIES.general;
  const [imgOk, setImgOk] = useState(Boolean(item.image));
  const translated = lang === 'fr' && Boolean(item.titleFr);
  const title = translated ? item.titleFr : item.title;
  const summary = translated ? item.summaryFr ?? item.summary : item.summary;

  return (
    <article
      className={`card ${isRead ? 'is-read' : ''}`}
      style={{ '--accent': cat.color, '--delay': `${Math.min(index, 12) * 35}ms` }}
    >
      {imgOk && (
        <div className="card-img">
          <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
        </div>
      )}
      <div className="card-body">
        <div className="card-meta">
          <span className="tag">{cat.label}</span>
          <span className="src">{item.source}</span>
          {isNew && !isRead && <span className="new">NEW</span>}
          {translated && (
            <span className="tr" title={`Original : ${item.title}`}>
              traduit
            </span>
          )}
          <time dateTime={item.date} title={new Date(item.date).toLocaleString('fr-FR')}>
            {timeAgo(item.date, now)}
          </time>
        </div>

        <a className="card-title" href={item.link} target="_blank" rel="noopener noreferrer" onClick={() => onOpen(item.id)}>
          {title}
        </a>

        {summary && <p className="card-summary">{summary}</p>}

        <div className="card-actions">
          <button
            className={`icon-btn ${isRead ? 'on' : ''}`}
            onClick={() => onToggleRead(item.id)}
            title={isRead ? 'Marquer non lu' : 'Marquer lu'}
            aria-pressed={isRead}
          >
            {isRead ? '◉' : '○'} <span>{isRead ? 'Lu' : 'Non lu'}</span>
          </button>
          <button
            className={`icon-btn fav ${isFav ? 'on' : ''}`}
            onClick={() => onToggleFav(item)}
            title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            aria-pressed={isFav}
          >
            {isFav ? '★' : '☆'}
          </button>
        </div>
      </div>
      {!isRead && <span className="unread-bar" aria-hidden />}
    </article>
  );
}

function Clock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="clock">
      <span className="clock-time">{t.toLocaleTimeString('fr-FR')}</span>
      <span className="clock-date">{t.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' })}</span>
    </div>
  );
}

function Stat({ label, value, hint, accent = '#e6edf7' }) {
  return (
    <div className="stat" style={{ '--accent': accent }}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

function Panel({ title, children, className = '' }) {
  return (
    <div className={`panel ${className}`}>
      <h2 className="panel-title">{title}</h2>
      <div className="panel-body">{children}</div>
    </div>
  );
}

function NavBtn({ active, onClick, label, count, color }) {
  return (
    <button className={`nav-btn ${active ? 'active' : ''}`} onClick={onClick} style={color ? { '--accent': color } : undefined}>
      {color && <span className="dot" style={{ background: color }} />}
      <span>{label}</span>
      <span className="count">{count}</span>
    </button>
  );
}

function Empty({ title, text }) {
  return (
    <div className="empty">
      <div className="empty-icon">◇</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

function Skeletons() {
  return (
    <div className="cards grid">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="card skeleton" />
      ))}
    </div>
  );
}
