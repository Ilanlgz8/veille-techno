import { memo, useState } from 'react';
import { catOf, faviconUrl, gradient, texts, timeAgo } from './lib.js';
import { CheckIcon, StarIcon, TopicIcon } from './Icons.jsx';

/** Variables CSS de couleur du sujet, utilisées pour les halos et bordures. */
export const tint = (item) => {
  const c = catOf(item);
  return { '--c': c.from, '--c2': c.to, '--glow': c.glow };
};

/** Image de l'article, ou visuel coloré du sujet si l'article n'en a pas. */
export function Cover({ item, className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  const cat = catOf(item);
  if (item.image && !failed) {
    return (
      <div className={`cover ${className}`}>
        <img src={item.image} alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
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
    <span className={`chip ${solid ? 'solid' : ''}`} style={solid ? { background: gradient(cat) } : { color: cat.color }}>
      {!solid && <i style={{ background: gradient(cat) }} />}
      {cat.label}
    </span>
  );
}

export function Actions({ item, isRead, isFav, onToggleRead, onToggleFav }) {
  return (
    <div className="actions">
      <button className={`act ${isRead ? 'on' : ''}`} onClick={() => onToggleRead(item.id)} title={isRead ? 'Marquer comme non lu' : 'Marquer comme lu'} aria-pressed={isRead}>
        <CheckIcon />
      </button>
      <button className={`act fav ${isFav ? 'on' : ''}`} onClick={() => onToggleFav(item)} title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={isFav}>
        <StarIcon filled={isFav} />
      </button>
    </div>
  );
}

/** Carte en verre : image en haut, texte en dessous. */
export const Card = memo(function Card({ item, site, now, lang, isRead, isFav, isNew, onOpen, onToggleRead, onToggleFav, className = '' }) {
  const t = texts(item, lang);
  return (
    <article className={`card reveal tilt ${className} ${isRead ? 'is-read' : ''}`} data-id={item.id} style={tint(item)}>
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
});

/** Grande carte : le titre est posé sur l'image. */
export const Feature = memo(function Feature({ item, site, now, lang, isRead, isFav, onOpen, onToggleRead, onToggleFav }) {
  const t = texts(item, lang);
  return (
    <article className={`feature reveal tilt ${isRead ? 'is-read' : ''}`} data-id={item.id} style={tint(item)}>
      <button className="hit" onClick={() => onOpen(item)} aria-label={`Lire : ${t.title}`} />
      <Cover item={item} />
      <div className="feature-shade" />
      <div className="feature-top">
        <Chip item={item} solid />
        <Actions item={item} isRead={isRead} isFav={isFav} onToggleRead={onToggleRead} onToggleFav={onToggleFav} />
      </div>
      <div className="feature-body">
        <h3>{t.title}</h3>
        {t.summary && <p>{t.summary}</p>}
        <div className="feature-meta">
          <SourceLabel item={item} site={site} />
          <span>·</span>
          <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
        </div>
      </div>
    </article>
  );
});

/** Ligne compacte : vignette + titre. */
export const Mini = memo(function Mini({ item, site, now, lang, isRead, onOpen, index }) {
  const t = texts(item, lang);
  return (
    <article className={`mini reveal ${isRead ? 'is-read' : ''}`} data-id={item.id} style={tint(item)}>
      <button className="hit" onClick={() => onOpen(item)} aria-label={`Lire : ${t.title}`} />
      {index != null && <span className="mini-num">{String(index + 1).padStart(2, '0')}</span>}
      <Cover item={item} />
      <div className="mini-text">
        <h4>{t.title}</h4>
        <div className="mini-meta">
          <SourceLabel item={item} site={site} />
          <span>·</span>
          <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
        </div>
      </div>
    </article>
  );
});
