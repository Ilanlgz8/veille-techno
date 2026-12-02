import { useState } from 'react';
import { catOf, faviconUrl, gradient, texts, timeAgo } from './lib.js';
import { CheckIcon, StarIcon, TopicIcon } from './Icons.jsx';

/** Image de l'article, ou visuel coloré du sujet si l'article n'en a pas. */
export function Cover({ item, className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  const cat = catOf(item);
  if (item.image && !failed) {
    return (
      <div className={`cover ${className}`}>
        <img src={item.image} alt="" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      </div>
    );
  }
  return (
    <div className={`cover placeholder ${className}`} style={{ background: gradient(cat) }} aria-hidden>
      <TopicIcon name={cat.icon} className="ph-icon" />
      <span className="ph-source">{item.source}</span>
    </div>
  );
}

export function SourceLabel({ item, site }) {
  const [ok, setOk] = useState(true);
  const icon = site ? faviconUrl(site) : null;
  return (
    <span className="source">
      {icon && ok && <img src={icon} alt="" width="16" height="16" loading="lazy" onError={() => setOk(false)} />}
      {item.source}
    </span>
  );
}

export function Chip({ item, solid = false }) {
  const cat = catOf(item);
  return (
    <span
      className={`chip ${solid ? 'solid' : ''}`}
      style={solid ? { background: gradient(cat) } : { color: cat.color, background: `color-mix(in srgb, ${cat.color} 12%, transparent)` }}
    >
      {cat.label}
    </span>
  );
}

function Actions({ item, isRead, isFav, onToggleRead, onToggleFav, light = false }) {
  return (
    <div className={`actions ${light ? 'light' : ''}`}>
      <button
        className={`act ${isRead ? 'on' : ''}`}
        onClick={() => onToggleRead(item.id)}
        title={isRead ? 'Marquer comme non lu' : 'Marquer comme lu'}
        aria-pressed={isRead}
      >
        <CheckIcon />
      </button>
      <button
        className={`act fav ${isFav ? 'on' : ''}`}
        onClick={() => onToggleFav(item)}
        title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        aria-pressed={isFav}
      >
        <StarIcon filled={isFav} />
      </button>
    </div>
  );
}

/** Carte classique : image en haut, texte en dessous. */
export function Card({ item, site, now, lang, isRead, isFav, isNew, onOpen, onToggleRead, onToggleFav }) {
  const t = texts(item, lang);
  return (
    <article className={`card ${isRead ? 'is-read' : ''}`}>
      <button className="hit" onClick={() => onOpen(item)} aria-label={`Lire : ${t.title}`} />
      <div className="card-media">
        <Cover item={item} />
        {isNew && !isRead && <span className="new">Nouveau</span>}
      </div>
      <div className="card-body">
        <div className="row">
          <Chip item={item} />
          <time className="time" dateTime={item.date}>{timeAgo(item.date, now)}</time>
        </div>
        <h3 className="card-title">{t.title}</h3>
        {t.summary && <p className="card-summary">{t.summary}</p>}
        <div className="card-foot">
          <SourceLabel item={item} site={site} />
          <Actions item={item} isRead={isRead} isFav={isFav} onToggleRead={onToggleRead} onToggleFav={onToggleFav} />
        </div>
      </div>
    </article>
  );
}

/** Grande carte : le titre est posé sur l'image. */
export function OverlayCard({ item, site, now, lang, isRead, isFav, onOpen, onToggleRead, onToggleFav, big = false, eager = false }) {
  const t = texts(item, lang);
  return (
    <article className={`overlay ${big ? 'big' : ''} ${isRead ? 'is-read' : ''}`}>
      <button className="hit" onClick={() => onOpen(item)} aria-label={`Lire : ${t.title}`} />
      <Cover item={item} eager={eager} />
      <div className="overlay-shade" />
      <div className="overlay-top">
        <Chip item={item} solid />
        <Actions item={item} isRead={isRead} isFav={isFav} onToggleRead={onToggleRead} onToggleFav={onToggleFav} light />
      </div>
      <div className="overlay-body">
        <h3 className="overlay-title">{t.title}</h3>
        {big && t.summary && <p className="overlay-summary">{t.summary}</p>}
        <div className="overlay-meta">
          <SourceLabel item={item} site={site} />
          <span>·</span>
          <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
        </div>
      </div>
    </article>
  );
}

/** Mosaïque "à la une" : 1 grande carte + 4 petites. */
export function Bento({ items, props }) {
  if (!items.length) return null;
  const [first, ...others] = items;
  return (
    <div className="bento">
      <OverlayCard {...props(first)} big eager />
      {others.slice(0, 4).map((it) => (
        <OverlayCard key={it.id} {...props(it)} />
      ))}
    </div>
  );
}
