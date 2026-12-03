// Accueil « Édition » : la page d'accueil mise en page comme un journal.
//   - le bandeau du titre (date, édition, chiffres du jour)
//   - trois colonnes : « À ne pas manquer » · la une · « Dans tes alertes »
//   - « Les rubriques » : les derniers titres de chaque sujet, en colonnes
// Elle marche avec les deux thèmes (sombre et journal) : seules les couleurs changent.
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, texts, timeAgo, useStoredState } from './lib.js';
import { ArrowRight } from './Icons.jsx';
import { Chip, Cover, SourceLabel, tint } from './Cards.jsx';
import { Counter } from './ui.jsx';
import { toReader } from './Alertes.jsx';
import './edition.css';

const TOPICS = Object.entries(CATEGORIES);
const ALERTS_URL = `${import.meta.env.BASE_URL}data/alerts.json`;
const PER_RUBRIQUE = 4;
const PERSO = new Set(['football', 'automobile']);
/** Titre sans le nom du site collé à la fin par Google (« … - Le Monde »). */
const cleanTitle = (t = '') => t.replace(/\s+[-|–—·]\s+[^|–—·]{2,40}$/, '');

/**
 * Choix des articles de la page :
 *   - la une : le plus récent qui a une image
 *   - « À ne pas manquer » : le plus récent de chaque sujet (hors une), pour avoir de tout
 *   - les rubriques : les suivants de chaque sujet
 * `used` contient tout ce qui est affiché, pour ne pas le répéter plus bas.
 */
export function frontPicks(pool, withImage) {
  const une = withImage(pool)[0] ?? null;
  const used = new Set(une ? [une.id] : []);
  const essentials = [];
  for (const [id] of TOPICS) {
    const it = pool.find((x) => x.category === id && !used.has(x.id));
    if (it) {
      essentials.push(it);
      used.add(it.id);
    }
  }
  essentials.sort((a, b) => new Date(b.date) - new Date(a.date));
  const rubriques = TOPICS.map(([id, t]) => {
    const list = pool.filter((x) => x.category === id && !used.has(x.id)).slice(0, PER_RUBRIQUE);
    list.forEach((x) => used.add(x.id));
    return { id, t, list, total: pool.filter((x) => x.category === id).length };
  });
  return { une, essentials, rubriques, used };
}

/** Les 3 dernières alertes non lues (fichier data/alerts.json, comme l'onglet « Mes alertes »). */
function useLatestAlerts() {
  const [data, setData] = useState(null);
  const [readIds, setReadIds] = useStoredState('vt:alertes:read', []);
  useEffect(() => {
    fetch(ALERTS_URL, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, []);
  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const nameOf = useMemo(() => Object.fromEntries((data?.axes ?? []).map((a) => [a.id, a.name])), [data]);
  // la tech d'abord, les centres d'intérêt perso (foot, auto) ensuite ; du plus récent au plus ancien
  const unread = (data?.items ?? [])
    .filter((it) => !readSet.has(it.id))
    .sort((a, b) => PERSO.has(a.axe) - PERSO.has(b.axe) || new Date(b.date) - new Date(a.date));
  const markRead = (id) => setReadIds((ids) => (ids.includes(id) ? ids : [id, ...ids].slice(0, 4000)));
  return { ready: Boolean(data), latest: unread.slice(0, 3), count: unread.length, nameOf, markRead };
}

export function EditionFront({ data, counts, go, props, lang, now, picks, onReadAlert, children }) {
  const { une, essentials, rubriques } = picks;
  const alerts = useLatestAlerts();
  // date et heure de la dernière mise à jour des articles (« Édition de 10 h »)
  const updated = new Date(data.generatedAt);
  const edition = `Édition de ${updated.getHours()} h`;
  const today = updated.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const openAlert = (it) => {
    alerts.markRead(it.id);
    const list = alerts.latest.map((x) => toReader(x, alerts.nameOf[x.axe]));
    onReadAlert(toReader(it, alerts.nameOf[it.axe]), list);
  };

  return (
    <div className="ed">
      <header className="ed-mast">
        <div className="ed-mast-line">
          <span className="ed-date">{today} · {edition}</span>
          <span className="ed-figures">
            <b><Counter value={counts.unread} /></b> non lus · <b>{data.sources.filter((s) => s.ok).length}</b> sources · mis à jour {timeAgo(data.generatedAt, now)}
          </span>
        </div>
        <h1 className="ed-title">VEILLE<span>//</span>TECH</h1>
        <p className="ed-motto">L’essentiel de la tech, en français.</p>
      </header>

      {children /* bandeau « En continu » */}

      <div className="ed-front">
        <aside className="ed-col ed-essentials" aria-labelledby="ed-ess">
          <h2 className="ed-kicker" id="ed-ess">À ne pas manquer</h2>
          <ol>
            {essentials.map((it, i) => (
              <li key={it.id} className={props(it).isRead ? 'is-read' : ''} style={tint(it)}>
                <span className="ed-num">{i + 1}</span>
                <button onClick={() => props(it).onOpen(it)}>
                  <small>{CATEGORIES[it.category]?.label}</small>
                  <strong>{texts(it, lang).title}</strong>
                </button>
              </li>
            ))}
          </ol>
          <p className="ed-note">Le plus récent de chaque rubrique.</p>
        </aside>

        {une && <Une {...props(une)} />}

        <aside className="ed-col ed-alerts" aria-labelledby="ed-al">
          <h2 className="ed-kicker" id="ed-al">Dans tes alertes</h2>
          {alerts.ready && alerts.latest.length === 0 && <p className="ed-note">Tout est lu. Bravo !</p>}
          {alerts.latest.map((it) => (
            <article key={it.id} className="ed-alert">
              <small>{alerts.nameOf[it.axe] ?? it.axe}</small>
              <button onClick={() => openAlert(it)}>{cleanTitle(it.title)}</button>
              <span>{it.site} · {timeAgo(it.date, now)}</span>
            </article>
          ))}
          <button className="ed-more" onClick={() => go('alertes')}>
            Toutes mes alertes{alerts.count > 0 ? ` (${alerts.count} non lues)` : ''} <ArrowRight />
          </button>
        </aside>
      </div>

      <section className="ed-rubriques" aria-labelledby="ed-rub">
        <h2 className="ed-section" id="ed-rub">Les rubriques</h2>
        <div className="ed-rub-grid">
          {rubriques.map(({ id, t, list, total }) => (
            <div key={id} className="ed-rub" style={{ '--c': t.from, '--c2': t.to }}>
              <button className="ed-rub-head" onClick={() => go(id)}>
                <span>{t.label}</span>
                <small>{total} <ArrowRight /></small>
              </button>
              {list.length === 0 && <p className="ed-note">Rien de neuf sur la période.</p>}
              {list.map((it) => (
                <article key={it.id} className={`ed-rub-item ${props(it).isRead ? 'is-read' : ''}`}>
                  <button onClick={() => props(it).onOpen(it)}>{texts(it, lang).title}</button>
                  <span>{it.source} · {timeAgo(it.date, now)}</span>
                </article>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** La une : grande image, titre en gros, chapô. */
function Une({ item, site, now, lang, isRead, onOpen }) {
  const t = texts(item, lang);
  return (
    <article className={`ed-une ${isRead ? 'is-read' : ''}`} style={tint(item)}>
      <button className="hit" onClick={() => onOpen(item)} aria-label={`Lire : ${t.title}`} />
      <Cover item={item} eager />
      <div className="ed-une-text">
        <Chip item={item} />
        <h2>{t.title}</h2>
        {t.summary && <p>{t.summary}</p>}
        <div className="ed-une-meta">
          <SourceLabel item={item} site={site} />
          <span>·</span>
          <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
        </div>
      </div>
    </article>
  );
}
