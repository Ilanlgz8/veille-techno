// Onglet « Mes alertes » : les articles de tes alertes Google.
// Isolé du reste du site : ses propres données (data/alerts.json), son propre état « lu », son propre style.
//
// Mise en page pensée pour être légère :
//   - les axes dans une colonne à gauche (ordinateur) ou un panneau « Axes » (mobile)
//   - « À la une » : un grand article à la fois, qu'on fait défiler (balayage, flèches, ou tout seul)
//   - puis une rangée par axe, qu'on fait glisser sur le côté, avec « Tout voir »
//   - un axe choisi (ou une recherche) : une liste courte, 10 articles à la fois
// Un clic ouvre la vue lecture du site (comme les autres onglets) ; le lien vers le site est en bas de la vue.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { faviconUrl, gradient, normalize, timeAgo, useStoredState } from './lib.js';
import { ArrowLeft, ArrowRight, CheckIcon, SearchIcon, CloseIcon } from './Icons.jsx';
import { Counter } from './ui.jsx';
import { useScrollLock } from './motion.js';
import './alertes.css';

const DATA_URL = `${import.meta.env.BASE_URL}data/alerts.json`;
const FEATURED = 10;  // articles dans « À la une »
const RAIL = 8;       // articles par rangée
const PAGE = 10;      // articles par page dans la liste d'un axe
const AUTOPLAY = 7000;

/** Couleurs de l'onglet (fond, halo, barre de navigation). */
export const ALERTES = { from: '#06b6d4', to: '#8b5cf6', glow: '#22d3ee', bg: ['#0e7490', '#6d28d9', '#1d4ed8'] };

/** Une couleur par axe (id du secret ALERT_FEEDS). Un axe inconnu prend les couleurs de l'onglet. */
const AXE_COLORS = {
  ia: ['#a855f7', '#ec4899'],
  'developpement-web': ['#3b82f6', '#22d3ee'],
  react: ['#06b6d4', '#38bdf8'],
  nextjs: ['#64748b', '#cbd5e1'],
  'securite-web': ['#f43f5e', '#f97316'],
  'composants-pc': ['#f97316', '#facc15'],
  'nouveautes-informatique': ['#f59e0b', '#f472b6'],
  football: ['#22c55e', '#14b8a6'],
  automobile: ['#475569', '#0ea5e9'],
};
/** Ordre d'affichage des axes : la tech d'abord, les centres d'intérêt perso à la fin. Un axe absent de la liste va à la fin. */
const AXE_ORDER = ['ia', 'developpement-web', 'react', 'nextjs', 'securite-web', 'nouveautes-informatique', 'composants-pc', 'football', 'automobile'];
const rank = (id) => (AXE_ORDER.includes(id) ? AXE_ORDER.indexOf(id) : AXE_ORDER.length);

/** Icône de chaque axe (traits simples, même style que le reste du site). */
const AXE_ICONS = {
  ia: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  'developpement-web': <><path d="m8 7-5 5 5 5" /><path d="m16 7 5 5-5 5" /><path d="m14 4-4 16" /></>,
  react: <><circle cx="12" cy="12" r="1.6" /><ellipse cx="12" cy="12" rx="10" ry="4" /><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" /></>,
  nextjs: <><circle cx="12" cy="12" r="9" /><path d="M9 16V8l7 9" /><path d="M15 8v5" /></>,
  'securite-web': <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.1 7.5 9.5 4.3-1.4 7.5-4.9 7.5-9.5V6z" /><path d="m9 12 2 2 4-4" /></>,
  'nouveautes-informatique': <><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M2 19h20" /></>,
  'composants-pc': <><rect x="7" y="7" width="10" height="10" rx="1.5" /><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" /></>,
  football: <><circle cx="12" cy="12" r="9" /><path d="m12 7 4 3-1.5 4.5h-5L8 10z" /><path d="M12 3v4M21 10.5l-5-.5M18 19l-3.5-4.5M6 19l3.5-4.5M3 10.5l5-.5" /></>,
  automobile: <><path d="M5 16V11l2-5h10l2 5v5" /><path d="M3 16h18v3H3z" /><circle cx="7.5" cy="16" r="1.5" /><circle cx="16.5" cy="16" r="1.5" /></>,
};
function AxeIcon({ id, ...p }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      {AXE_ICONS[id] ?? <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></>}
    </svg>
  );
}

const colorsOf = (axe) => {
  const [from, to] = AXE_COLORS[axe] ?? [ALERTES.from, ALERTES.to];
  return { from, to };
};
const tintOf = (axe) => {
  const c = colorsOf(axe);
  return { '--c': c.from, '--c2': c.to };
};
/** Article d'alerte → format de la vue lecture du site (Reader.jsx). */
export function toReader(it, axeName) {
  const c = colorsOf(it.axe);
  return {
    id: `al-${it.id}`,
    title: it.title,
    link: it.link,
    source: it.site,
    siteUrl: it.site ? `https://${it.site}` : undefined,
    date: it.date,
    image: it.image ?? null,
    summary: it.summary ?? '',
    content: it.content || it.summary || '',
    lang: 'fr', // pas de traduction pour les alertes : texte affiché tel quel
    // couleurs et nom de l'axe, utilisés par les puces, la couverture et le bouton de la vue lecture
    palette: { label: axeName ?? it.axe, title: axeName ?? it.axe, color: c.to, from: c.from, to: c.to, glow: c.from, icon: 'news' },
  };
}

/** Les articles avec image d'abord (plus agréables à l'œil), sans changer l'ordre sinon. */
const imagesFirst = (list) => [...list.filter((it) => it.image), ...list.filter((it) => !it.image)];

// ======================================================================
// Page
// ======================================================================
export function AlertesPage({ now, onRead }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [axe, setAxe] = useState('');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  const [sheet, setSheet] = useState(false); // liste des axes sur mobile
  const [readIds, setReadIds] = useStoredState('vt:alertes:read', []);
  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const topRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    fetch(DATA_URL, { cache: 'no-cache' })
      .then((r) => {
        if (r.status === 404) return { axes: [], items: [] }; // pas encore de données
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => setVisible(PAGE), [axe, query]);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const items = data?.items ?? [];
  const axes = useMemo(() => [...(data?.axes ?? [])].sort((a, b) => rank(a.id) - rank(b.id)), [data]);
  const nameOf = useMemo(() => Object.fromEntries(axes.map((a) => [a.id, a.name])), [axes]);
  const isRead = useCallback((it) => readSet.has(it.id), [readSet]);
  const markRead = useCallback((id) => setReadIds((ids) => (ids.includes(id) ? ids : [id, ...ids].slice(0, 4000))), [setReadIds]);
  const toggleRead = useCallback(
    (id) => setReadIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids].slice(0, 4000))),
    [setReadIds]
  );

  const unread = items.filter((it) => !readSet.has(it.id)).length;
  const unreadOf = (id) => items.filter((it) => it.axe === id && !readSet.has(it.id)).length;
  const q = normalize(query.trim());

  // Ce qu'on affiche selon le mode
  const scoped = useMemo(() => {
    if (q) return items.filter((it) => normalize(`${it.title} ${it.summary} ${it.site}`).includes(q));
    return axe ? items.filter((it) => it.axe === axe) : items;
  }, [items, axe, q]);

  // À la une : les plus récents non lus (avec image de préférence), un axe après l'autre pour varier
  const featured = useMemo(() => {
    const fresh = scoped.filter((it) => !readSet.has(it.id));
    const pool = fresh.length >= 3 ? fresh : scoped;
    if (axe) return pool.length > 4 ? imagesFirst(pool.slice(0, 12)).slice(0, 3) : [];
    const byAxe = axes.map((a) => imagesFirst(pool.filter((it) => it.axe === a.id).slice(0, 12)));
    const out = [];
    for (let round = 0; out.length < FEATURED && byAxe.some((l) => l[round]); round++) {
      const next = byAxe.map((l) => l[round]).filter(Boolean).sort((x, y) => y.date.localeCompare(x.date));
      out.push(...next.slice(0, FEATURED - out.length));
    }
    return out;
  }, [scoped, readSet, axe, axes]);
  const featuredIds = useMemo(() => new Set(featured.map((it) => it.id)), [featured]);

  const pick = (id) => {
    setAxe(id);
    setQuery('');
    setSearchOpen(false);
    setSheet(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Ordre de lecture (article précédent / suivant dans la vue lecture) = ordre affiché à l'écran
  const order = useMemo(() => {
    if (q) return scoped;
    if (axe) return [...featured, ...scoped.filter((it) => !featuredIds.has(it.id))];
    const rails = axes.flatMap((a) => imagesFirst(items.filter((it) => it.axe === a.id && !featuredIds.has(it.id))).slice(0, RAIL));
    return [...featured, ...rails];
  }, [q, axe, scoped, featured, featuredIds, axes, items]);

  const openArticle = useCallback(
    (it) => {
      markRead(it.id);
      if (!onRead) return window.open(it.link, '_blank', 'noopener');
      const list = order.some((x) => x.id === it.id) ? order : [it, ...order];
      onRead(toReader(it, nameOf[it.axe]), list.map((x) => toReader(x, nameOf[x.axe])));
    },
    [markRead, onRead, order, nameOf]
  );

  const card = { now, nameOf, isRead, onOpen: openArticle, onToggleRead: toggleRead };
  const lastUpdate = data?.generatedAt ? timeAgo(data.generatedAt, now) : null;

  return (
    <div className="alertes" ref={topRef}>
      {/* En-tête compact */}
      <header className="al-head">
        <div>
          <p className="al-kicker">Mon dispositif de veille</p>
          <h1>Mes alertes</h1>
          {data && (
            <p className="al-meta">
              <b>{unread}</b> non lus · {items.length} articles · {axes.length} axes
              {lastUpdate && <> · mis à jour {lastUpdate}</>}
            </p>
          )}
        </div>
        <div className={`al-search ${searchOpen || query ? 'open' : ''}`}>
          <button className="al-search-btn" onClick={() => setSearchOpen(true)} aria-label="Chercher dans les alertes"><SearchIcon /></button>
          <input
            type="search"
            placeholder="Chercher…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => !query && setSearchOpen(false)}
            ref={searchRef}
          />
          {query && <button className="al-search-clear" onClick={() => { setQuery(''); setSearchOpen(false); }} aria-label="Effacer"><CloseIcon /></button>}
        </div>
      </header>

      {error && (
        <div className="empty">
          <h3>Impossible de charger les alertes</h3>
          <p>({error})</p>
        </div>
      )}
      {!data && !error && <div className="loader" aria-label="Chargement"><span /><span /><span /></div>}

      {data && !items.length && (
        <div className="empty">
          <h3>Aucune alerte pour l’instant</h3>
          <p>Les articles apparaîtront après le prochain passage de l’Action « Mise à jour des alertes Google ».</p>
        </div>
      )}

      {data && items.length > 0 && (
        <div className="al-layout">
          {/* Ordinateur : les axes dans une colonne à gauche, qui reste visible */}
          <aside className="al-side">
            <AxeList axes={axes} active={q ? null : axe} unread={unread} unreadOf={unreadOf} onPick={pick} />
          </aside>

          <div className="al-main">
            {/* Mobile : un bouton qui ouvre la liste des axes */}
            <button className="al-mobile-axes" onClick={() => setSheet(true)} style={tintOf(axe)}>
              <span className="al-axe-icon small">{axe ? <AxeIcon id={axe} /> : <BellIcon />}</span>
              <span className="al-mobile-axes-text">
                <small>{axe ? `Axe · ${unreadOf(axe)} non lus` : `Tous les axes · ${unread} non lus`}</small>
                <strong>{axe ? nameOf[axe] ?? axe : 'Toutes les alertes'}</strong>
              </span>
              <span className="al-mobile-axes-cta">Changer</span>
            </button>

            {!q && axe && (
              <AxeHeader
                axe={axes.find((a) => a.id === axe) ?? { id: axe, name: nameOf[axe] ?? axe }}
                unread={unreadOf(axe)}
                total={items.filter((it) => it.axe === axe).length}
                onPrev={() => pick(axes[(axes.findIndex((a) => a.id === axe) - 1 + axes.length) % axes.length].id)}
                onNext={() => pick(axes[(axes.findIndex((a) => a.id === axe) + 1) % axes.length].id)}
                onAllRead={() => setReadIds((ids) => [...new Set([...items.filter((it) => it.axe === axe).map((it) => it.id), ...ids])].slice(0, 4000))}
              />
            )}

            {q ? (
              <ListBlock title={`Résultats pour « ${query.trim()} »`} list={scoped} visible={visible} setVisible={setVisible} card={card} empty="Aucun article ne correspond." />
            ) : (
              <>
                {featured.length > 0 && <Carousel items={featured} {...card} />}

                {axe ? (
                  <ListBlock
                    title="Tous les articles"
                    list={scoped.filter((it) => !featuredIds.has(it.id))}
                    visible={visible}
                    setVisible={setVisible}
                    card={card}
                    empty="Rien de plus pour cet axe pour le moment."
                  />
                ) : (
                  axes.map((a) => {
                    const list = imagesFirst(items.filter((it) => it.axe === a.id && !featuredIds.has(it.id))).slice(0, RAIL);
                    if (!list.length) return null;
                    return <Rail key={a.id} axe={a} list={list} total={a.count ?? list.length} onAll={() => pick(a.id)} card={card} />;
                  })
                )}
              </>
            )}
          </div>
        </div>
      )}

      {sheet && (
        <AxeSheet onClose={() => setSheet(false)}>
          <AxeList axes={axes} active={q ? null : axe} unread={unread} unreadOf={unreadOf} onPick={pick} />
        </AxeSheet>
      )}
    </div>
  );
}

// ======================================================================
// Navigation : liste des axes (colonne à gauche, ou panneau sur mobile)
// ======================================================================
function AxeList({ axes, active, unread, unreadOf, onPick }) {
  return (
    <nav className="al-axe-list" aria-label="Axes de veille">
      <p className="al-side-title">Mes axes</p>
      <button className={`al-axe-item ${active === '' ? 'on' : ''}`} onClick={() => onPick('')} style={tintOf('')} aria-current={active === '' ? 'page' : undefined}>
        <span className="al-axe-icon small"><BellIcon /></span>
        <span className="al-axe-name">Toutes les alertes</span>
        {unread > 0 && <span className="al-axe-badge">{unread}</span>}
      </button>
      <span className="al-side-sep" aria-hidden />
      {axes.map((a) => {
        const n = unreadOf(a.id);
        return (
          <button key={a.id} className={`al-axe-item ${active === a.id ? 'on' : ''}`} onClick={() => onPick(a.id)} style={tintOf(a.id)} aria-current={active === a.id ? 'page' : undefined}>
            <span className="al-axe-icon small"><AxeIcon id={a.id} /></span>
            <span className="al-axe-name">{a.name}</span>
            {n > 0 && <span className="al-axe-badge">{n}</span>}
          </button>
        );
      })}
    </nav>
  );
}

/** Panneau qui monte depuis le bas (mobile). */
function AxeSheet({ onClose, children }) {
  useScrollLock();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet al-sheet" role="dialog" aria-modal="true" aria-label="Choisir un axe" onClick={(e) => e.stopPropagation()} data-lenis-prevent>
        <span className="sheet-grip" aria-hidden />
        {children}
      </div>
    </div>
  );
}

/** En-tête d'un axe ouvert : nom, non lus, axe voisin, tout marquer comme lu. */
function AxeHeader({ axe, unread, total, onPrev, onNext, onAllRead }) {
  return (
    <section className="al-axe-head" style={tintOf(axe.id)}>
      <span className="al-axe-icon big"><AxeIcon id={axe.id} /></span>
      <div className="al-axe-head-text">
        <h2>{axe.name}</h2>
        <p><b><Counter value={unread} /></b> non lus · {total} articles</p>
      </div>
      <div className="al-axe-head-actions">
        {unread > 0 && <button className="al-allread" onClick={onAllRead}><CheckIcon /> Tout marquer comme lu</button>}
        <div className="al-axe-switch">
          <button onClick={onPrev} aria-label="Axe précédent"><ArrowLeft /></button>
          <button onClick={onNext} aria-label="Axe suivant"><ArrowRight /></button>
        </div>
      </div>
    </section>
  );
}

// ======================================================================
// À la une : un grand article à la fois
// ======================================================================
function Carousel({ items, now, nameOf, isRead, onOpen }) {
  const track = useRef(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = items.length;

  const goTo = useCallback((k) => {
    const el = track.current;
    if (!el) return;
    const idx = (k + n) % n;
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
  }, [n]);

  // index courant d'après le défilement (balayage au doigt compris)
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setI(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1))));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    track.current?.scrollTo({ left: 0 });
    setI(0);
  }, [items[0]?.id]);

  // défilement automatique, en pause au survol / au toucher / si l'onglet est caché
  useEffect(() => {
    if (paused || n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => !document.hidden && goTo(i + 1), AUTOPLAY);
    return () => clearTimeout(t);
  }, [i, paused, n, goTo]);

  return (
    <section
      className="al-carousel"
      aria-roledescription="carrousel"
      aria-label="À la une"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div className="al-track" ref={track}>
        {items.map((it, k) => (
          <article key={it.id} className={`al-slide ${isRead(it) ? 'is-read' : ''}`} style={tintOf(it.axe)} aria-hidden={k !== i}>
            <Thumb item={it} eager={k === 0} big />
            <div className="al-slide-shade" />
            <button className="al-hit" onClick={() => onOpen(it)} tabIndex={k === i ? 0 : -1} aria-label={`Lire : ${it.title}`} />
            <div className="al-slide-text">
              <div className="al-slide-tags">
                <span className="al-label">À la une</span>
                <span className="al-chip solid">{nameOf[it.axe] ?? it.axe}</span>
              </div>
              <h2>{it.title}</h2>
              {it.summary && <p>{it.summary}</p>}
              <div className="al-slide-meta">
                <Site item={it} />
                <span>·</span>
                <time dateTime={it.date}>{timeAgo(it.date, now)}</time>
              </div>
            </div>
          </article>
        ))}
      </div>

      {n > 1 && (
        <>
          <div className="al-arrows">
            <button onClick={() => goTo(i - 1)} aria-label="Article précédent"><ArrowLeft /></button>
            <button onClick={() => goTo(i + 1)} aria-label="Article suivant"><ArrowRight /></button>
          </div>
          <div className="al-dots">
            {items.map((it, k) => (
              <button key={it.id} className={k === i ? 'on' : ''} onClick={() => goTo(k)} aria-label={`Article ${k + 1}`}>
                <span key={`${i}-${paused}`} className={k === i && !paused ? 'run' : ''} style={{ animationDuration: `${AUTOPLAY}ms` }} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// ======================================================================
// Rangée d'un axe : on la fait glisser sur le côté
// ======================================================================
function Rail({ axe, list, total, onAll, card }) {
  const ref = useRef(null);
  const scroll = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <section className="al-rail" style={tintOf(axe.id)}>
      <div className="al-rail-head">
        <h2><i />{axe.name}</h2>
        <div className="al-rail-tools">
          {list.length > 4 && (
            <>
              <button className="al-rail-arrow" onClick={() => scroll(-1)} aria-label="Défiler à gauche"><ArrowLeft /></button>
              <button className="al-rail-arrow" onClick={() => scroll(1)} aria-label="Défiler à droite"><ArrowRight /></button>
            </>
          )}
          <button className="al-all" onClick={onAll}>Tout voir <small>{total}</small></button>
        </div>
      </div>
      <div className="al-rail-track" ref={ref}>
        {list.map((it) => <Tile key={it.id} item={it} {...card} />)}
      </div>
    </section>
  );
}

/** Carte de rangée : image + titre court. */
function Tile({ item, now, isRead, onOpen }) {
  return (
    <article className={`al-tile ${isRead(item) ? 'is-read' : ''}`} style={tintOf(item.axe)}>
      <button className="al-hit" onClick={() => onOpen(item)} aria-label={`Lire : ${item.title}`} />
      <Thumb item={item} />
      <h3>{item.title}</h3>
      <div className="al-tile-meta">
        <Site item={item} />
        <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
      </div>
    </article>
  );
}

// ======================================================================
// Liste courte (un axe, ou une recherche) : 10 articles à la fois
// ======================================================================
function ListBlock({ title, list, visible, setVisible, card, empty }) {
  return (
    <section className="al-list-block">
      <h2 className="al-list-title">{title}</h2>
      {!list.length ? (
        <p className="al-empty">{empty}</p>
      ) : (
        <>
          <div className="al-list">
            {list.slice(0, visible).map((it) => <Row key={it.id} item={it} {...card} />)}
          </div>
          {visible < list.length && (
            <button className="load-more" onClick={() => setVisible((v) => v + PAGE)}>
              Afficher plus <small>({list.length - visible})</small>
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Ligne compacte : vignette à gauche, titre et source à droite. */
function Row({ item, now, nameOf, isRead, onOpen, onToggleRead }) {
  const read = isRead(item);
  return (
    <article className={`al-row ${read ? 'is-read' : ''}`} style={tintOf(item.axe)}>
      <button className="al-hit" onClick={() => onOpen(item)} aria-label={`Lire : ${item.title}`} />
      <Thumb item={item} />
      <div className="al-row-text">
        <span className="al-chip"><i />{nameOf[item.axe] ?? item.axe}</span>
        <h3>{item.title}</h3>
        <div className="al-tile-meta">
          <Site item={item} />
          <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
        </div>
      </div>
      <button className={`act ${read ? 'on' : ''}`} onClick={() => onToggleRead(item.id)} title={read ? 'Marquer comme non lu' : 'Marquer comme lu'} aria-pressed={read}>
        <CheckIcon />
      </button>
    </article>
  );
}

// ======================================================================
// Petits éléments
// ======================================================================

/** Image de l'article ; sinon un visuel aux couleurs de l'axe avec le logo du site. */
function Thumb({ item, eager = false, big = false }) {
  const [failed, setFailed] = useState(false);
  if (item.image && !failed) {
    return (
      <div className={`al-thumb ${big ? 'big' : ''}`}>
        <img src={item.image} alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      </div>
    );
  }
  const c = colorsOf(item.axe);
  const icon = item.site ? faviconUrl(`https://${item.site}`) : null;
  return (
    <div className={`al-thumb ph ${big ? 'big' : ''}`} style={{ background: gradient(c) }} aria-hidden>
      {icon && <img className="al-ph-icon" src={icon} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} />}
      <span>{item.site}</span>
    </div>
  );
}

function Site({ item }) {
  const [ok, setOk] = useState(true);
  const icon = item.site ? faviconUrl(`https://${item.site}`) : null;
  return (
    <span className="al-site">
      {icon && ok && <img src={icon} alt="" width="14" height="14" loading="lazy" onError={() => setOk(false)} />}
      {item.site}
    </span>
  );
}

export function BellIcon(props) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </svg>
  );
}
