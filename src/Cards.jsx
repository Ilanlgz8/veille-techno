import { useState } from 'react';
import { CATEGORIES, texts, timeAgo } from './lib.js';
import { CheckIcon, StarIcon } from './Icons.jsx';

/** Image de l'article, ou visuel de remplacement aux couleurs de la catégorie. */
export function Cover({ item, className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  const cat = CATEGORIES[item.category] ?? CATEGORIES.general;
  if (item.image && !failed) {
    return (
      <div className={`cover ${className}`}>
        <img
          src={item.image}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }
  return (
    <div className={`cover placeholder ${className}`} style={{ '--c': cat.color }} aria-hidden>
      <span>{item.source}</span>
    </div>
  );
}

function Meta({ item, now, isNew, isRead }) {
  const cat = CATEGORIES[item.category] ?? CATEGORIES.general;
  return (
    <div className="meta">
      <span className="cat" style={{ color: cat.color }}>{cat.label}</span>
      <span className="dot-sep">·</span>
      <span className="src">{item.source}</span>
      {isNew && !isRead && <span className="badge-new">Nouveau</span>}
    </div>
  );
}

export function Card({ item, now, lang, isRead, isFav, isNew, onOpen, onToggleRead, onToggleFav }) {
  const t = texts(item, lang);
  return (
    <article className={`card ${isRead ? 'is-read' : ''}`}>
      <button className="card-hit" onClick={() => onOpen(item)} aria-label={`Lire : ${t.title}`} />
      <Cover item={item} />
      <div className="card-body">
        <Meta item={item} now={now} isNew={isNew} isRead={isRead} />
        <h3 className="card-title">{t.title}</h3>
        {t.summary && <p className="card-summary">{t.summary}</p>}
        <div className="card-foot">
          <time dateTime={item.date}>{timeAgo(item.date, now)}</time>
          <div className="card-actions">
            <button
              className={`mini-btn ${isRead ? 'on' : ''}`}
              onClick={() => onToggleRead(item.id)}
              title={isRead ? 'Marquer comme non lu' : 'Marquer comme lu'}
              aria-pressed={isRead}
            >
              <CheckIcon />
            </button>
            <button
              className={`mini-btn fav ${isFav ? 'on' : ''}`}
              onClick={() => onToggleFav(item)}
              title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              aria-pressed={isFav}
            >
              <StarIcon filled={isFav} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function Hero({ main, side, cardProps }) {
  const p = cardProps(main);
  const t = texts(main, p.lang);
  return (
    <section className="hero" aria-label="À la une">
      <article className={`hero-main ${p.isRead ? 'is-read' : ''}`}>
        <button className="card-hit" onClick={() => p.onOpen(main)} aria-label={`Lire : ${t.title}`} />
        <Cover item={main} className="hero-cover" eager />
        <div className="hero-body">
          <Meta item={main} {...p} />
          <h2 className="hero-title">{t.title}</h2>
          {t.summary && <p className="hero-summary">{t.summary}</p>}
          <time className="muted" dateTime={main.date}>{timeAgo(main.date, p.now)}</time>
        </div>
      </article>

      <div className="hero-side">
        {side.map((it) => {
          const sp = cardProps(it);
          const st = texts(it, sp.lang);
          return (
            <article key={it.id} className={`side-item ${sp.isRead ? 'is-read' : ''}`}>
              <button className="card-hit" onClick={() => sp.onOpen(it)} aria-label={`Lire : ${st.title}`} />
              <div className="side-text">
                <Meta item={it} {...sp} />
                <h3 className="side-title">{st.title}</h3>
                <time className="muted" dateTime={it.date}>{timeAgo(it.date, sp.now)}</time>
              </div>
              <Cover item={it} className="side-cover" />
            </article>
          );
        })}
      </div>
    </section>
  );
}
