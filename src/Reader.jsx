import { useEffect, useRef } from 'react';
import { catOf, gradient, longDate, texts } from './lib.js';
import { ArrowLeft, ArrowRight, CloseIcon, ExternalIcon, StarIcon } from './Icons.jsx';
import { Chip, Cover, SourceLabel, tint } from './Cards.jsx';
import { useScrollLock, useSwipe } from './motion.js';

/** Vue lecture : grande image, texte de l'article et lien vers l'original. */
export default function Reader({ item, site, lang, setLang, isFav, onToggleFav, onClose, prev, next, onNavigate }) {
  const panelRef = useRef(null);
  const t = texts(item, lang);
  const cat = catOf(item);
  const paragraphs = t.content.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const canTranslate = item.lang !== 'fr' && Boolean(item.titleFr);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && prev) onNavigate(prev);
      else if (e.key === 'ArrowRight' && next) onNavigate(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onNavigate, prev, next]);

  useScrollLock();
  // Balayer pour passer à l'article suivant / précédent
  useSwipe(panelRef, { onLeft: () => next && onNavigate(next), onRight: () => prev && onNavigate(prev), ignore: '.reader-bar' });

  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
    panelRef.current?.focus();
  }, [item.id]);

  return (
    <div className="reader-backdrop" onClick={onClose}>
      <div className="reader" role="dialog" aria-modal="true" aria-label={t.title} ref={panelRef} tabIndex={-1} data-lenis-prevent onClick={(e) => e.stopPropagation()} style={tint(item)}>
        <div className="reader-media">
          <Cover item={item} className="reader-cover" eager />
          <div className="reader-shade" />
          <div className="reader-bar">
            <button className="glass" onClick={onClose} aria-label="Fermer (Échap)"><CloseIcon /></button>
            <div className="reader-tools">
              {canTranslate && (
                <div className="seg glass-seg" role="group" aria-label="Langue">
                  <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button>
                  <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')}>VO</button>
                </div>
              )}
              <button className={`glass ${isFav ? 'fav-on' : ''}`} onClick={() => onToggleFav(item)} aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={isFav}>
                <StarIcon filled={isFav} />
              </button>
              <button className="glass" onClick={() => prev && onNavigate(prev)} disabled={!prev} aria-label="Article précédent (←)"><ArrowLeft /></button>
              <button className="glass" onClick={() => next && onNavigate(next)} disabled={!next} aria-label="Article suivant (→)"><ArrowRight /></button>
            </div>
          </div>
        </div>

        <article className="reader-body">
          <div className="reader-meta">
            <Chip item={item} solid />
            <SourceLabel item={item} site={site} />
          </div>
          <h1 className="reader-title">{t.title}</h1>
          <p className="reader-date">{longDate(item.date)}</p>

          {paragraphs.length ? (
            <div className="reader-text">
              {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
            </div>
          ) : (
            <p className="reader-empty">Pas d’aperçu disponible pour cet article.</p>
          )}

          <div className="reader-end">
            {t.translated && (
              <p className="reader-note">
                Traduit automatiquement · <button className="link" onClick={() => setLang('vo')}>voir la version originale</button>
              </p>
            )}
            <a className="cta" href={item.link} target="_blank" rel="noopener noreferrer" style={{ background: gradient(cat) }}>
              Lire l’article complet sur {item.source} <ExternalIcon />
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
