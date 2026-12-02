// Onglet « Alertes » : les articles de tes alertes Google, rangés par axe.
// Isolé du reste du site : ses propres données (data/alerts.json), son propre état « lu », son propre style.
import { useEffect, useMemo, useState } from 'react';
import { faviconUrl, gradient, normalize, timeAgo, useStoredState } from './lib.js';
import { CheckIcon, EyeOffIcon, ExternalIcon, SearchIcon } from './Icons.jsx';
import { Counter } from './ui.jsx';
import './alertes.css';

const DATA_URL = `${import.meta.env.BASE_URL}data/alerts.json`;
const PAGE = 30;

/** Couleurs de l'onglet (fond, halo, barre de navigation). */
export const ALERTES = { from: '#06b6d4', to: '#8b5cf6', glow: '#22d3ee', bg: ['#0e7490', '#6d28d9', '#1d4ed8'] };

/** Une couleur par axe (id du secret ALERT_FEEDS). Un axe inconnu prend les couleurs de l'onglet. */
const AXE_COLORS = {
  ia: ['#a855f7', '#ec4899'],
  'developpement-web': ['#3b82f6', '#22d3ee'],
  react: ['#06b6d4', '#38bdf8'],
  nextjs: ['#94a3b8', '#e2e8f0'],
  'securite-web': ['#f43f5e', '#f97316'],
  'composants-pc': ['#f97316', '#facc15'],
  'nouveautes-informatique': ['#f59e0b', '#f472b6'],
  football: ['#22c55e', '#14b8a6'],
  automobile: ['#64748b', '#0ea5e9'],
};
const colorsOf = (axe) => {
  const [from, to] = AXE_COLORS[axe] ?? [ALERTES.from, ALERTES.to];
  return { from, to };
};

export function AlertesPage({ now }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [axe, setAxe] = useState('');
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(PAGE);
  const [unreadOnly, setUnreadOnly] = useStoredState('vt:alertes:unreadOnly', false);
  const [readIds, setReadIds] = useStoredState('vt:alertes:read', []);
  const readSet = useMemo(() => new Set(readIds), [readIds]);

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

  useEffect(() => setVisible(PAGE), [axe, query, unreadOnly]);

  const items = data?.items ?? [];
  const axes = data?.axes ?? [];
  const nameOf = useMemo(() => Object.fromEntries(axes.map((a) => [a.id, a.name])), [axes]);

  const list = useMemo(() => {
    const q = normalize(query.trim());
    return items.filter(
      (it) =>
        (!axe || it.axe === axe) &&
        (!unreadOnly || !readSet.has(it.id)) &&
        (!q || normalize(`${it.title} ${it.summary} ${it.site}`).includes(q))
    );
  }, [items, axe, unreadOnly, readSet, query]);

  const unread = items.filter((it) => !readSet.has(it.id)).length;
  const countOf = (id) => items.filter((it) => it.axe === id && !readSet.has(it.id)).length;

  const markRead = (id) => setReadIds((ids) => (ids.includes(id) ? ids : [id, ...ids].slice(0, 4000)));
  const toggleRead = (id) => setReadIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids].slice(0, 4000)));
  const markAllRead = () => setReadIds((ids) => [...new Set([...list.map((it) => it.id), ...ids])].slice(0, 4000));

  return (
    <div className="alertes">
      <section className="topic-hero" style={{ '--c': ALERTES.from, '--c2': ALERTES.to, '--glow': ALERTES.glow }}>
        <span className="topic-hero-icon"><BellIcon /></span>
        <p className="kicker">Mon dispositif de veille</p>
        <h1 className="mega topic-mega">Mes alertes</h1>
        <p className="lead">Les articles trouvés par tes alertes Google, rangés par axe. Mis à jour automatiquement toutes les 2 h.</p>
        <div className="topic-stats">
          <div><strong><Counter value={items.length} /></strong><span>articles</span></div>
          <div><strong><Counter value={axes.length} /></strong><span>axes</span></div>
          <div><strong><Counter value={unread} /></strong><span>non lus</span></div>
          <button className="ghost" onClick={markAllRead}>Tout marquer comme lu</button>
        </div>
      </section>

      {error && (
        <div className="empty">
          <h3>Impossible de charger les alertes</h3>
          <p>({error})</p>
        </div>
      )}
      {!data && !error && <div className="loader" aria-label="Chargement"><span /><span /><span /></div>}

      {data && (
        <>
          <div className="al-axes">
            <button className={!axe ? 'on' : ''} onClick={() => setAxe('')} style={{ '--c': ALERTES.from, '--c2': ALERTES.to }}>
              Tous <small>{unread}</small>
            </button>
            {axes.map((a) => {
              const c = colorsOf(a.id);
              return (
                <button key={a.id} className={axe === a.id ? 'on' : ''} onClick={() => setAxe(axe === a.id ? '' : a.id)} style={{ '--c': c.from, '--c2': c.to }}>
                  <i style={{ background: gradient(c) }} />
                  {a.name}
                  <small>{countOf(a.id)}</small>
                  {!a.ok && <em title="Flux indisponible au dernier passage">off</em>}
                </button>
              );
            })}
          </div>

          <div className="al-tools">
            <label className="al-search">
              <SearchIcon />
              <input type="search" placeholder="Chercher dans les alertes…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <button className={`toggle ${unreadOnly ? 'on' : ''}`} onClick={() => setUnreadOnly(!unreadOnly)} aria-pressed={unreadOnly}>
              <EyeOffIcon /> Non lus uniquement
            </button>
          </div>

          {!list.length ? (
            <div className="empty">
              <h3>{items.length ? 'Rien ici pour le moment' : 'Aucune alerte pour l’instant'}</h3>
              <p>{items.length ? 'Essaie un autre axe ou retire un filtre.' : 'Les articles apparaîtront après le prochain passage de l’Action « Mise à jour des alertes Google ».'}</p>
            </div>
          ) : (
            <>
              <div className="al-grid">
                {list.slice(0, visible).map((it, i) => (
                  <AlerteCard
                    key={it.id}
                    item={it}
                    axeName={nameOf[it.axe] ?? it.axe}
                    now={now}
                    isRead={readSet.has(it.id)}
                    onOpen={() => markRead(it.id)}
                    onToggleRead={() => toggleRead(it.id)}
                    delay={Math.min(i, 11) * 40}
                  />
                ))}
              </div>
              {visible < list.length && (
                <button className="load-more" onClick={() => setVisible((v) => v + PAGE)}>
                  Afficher plus <small>({list.length - visible})</small>
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function AlerteCard({ item, axeName, now, isRead, onOpen, onToggleRead, delay }) {
  const c = colorsOf(item.axe);
  const [iconOk, setIconOk] = useState(true);
  const icon = item.site ? faviconUrl(`https://${item.site}`) : null;
  return (
    <article className={`al-card ${isRead ? 'is-read' : ''}`} style={{ '--c': c.from, '--c2': c.to, animationDelay: `${delay}ms` }}>
      <a className="al-hit" href={item.link} target="_blank" rel="noopener noreferrer" onClick={onOpen} aria-label={`Ouvrir : ${item.title}`} />
      <div className="al-top">
        <span className="al-chip"><i style={{ background: gradient(c) }} />{axeName}</span>
        <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
      </div>
      <h3>{item.title}</h3>
      {item.summary && <p>{item.summary}</p>}
      <div className="al-foot">
        <span className="al-site">
          {icon && iconOk && <img src={icon} alt="" width="16" height="16" loading="lazy" onError={() => setIconOk(false)} />}
          {item.site}
          <ExternalIcon />
        </span>
        <button className={`act ${isRead ? 'on' : ''}`} onClick={onToggleRead} title={isRead ? 'Marquer comme non lu' : 'Marquer comme lu'} aria-pressed={isRead}>
          <CheckIcon />
        </button>
      </div>
    </article>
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
