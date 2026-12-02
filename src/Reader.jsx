import { useEffect, useRef, useState } from 'react';
import { catOf, gradient, longDate, texts } from './lib.js';
import { ArrowLeft, ArrowRight, CloseIcon, ExternalIcon, StarIcon } from './Icons.jsx';
import { Chip, Cover, SourceLabel, tint } from './Cards.jsx';
import { useScrollLock, useSwipe } from './motion.js';

/**
 * Vue lecture.
 * Ordinateur : panneau qui glisse depuis la droite. Mobile : plein écran qui monte depuis le bas.
 */
export default function Reader({ item, site, lang, setLang, isFav, onToggleFav, onClose, prev, next, onNavigate, closing }) {
  const panelRef = useRef(null);
  const mediaRef = useRef(null);
  const [dir, setDir] = useState(null); // sens du changement d'article
  const t = texts(item, lang);
  const cat = catOf(item);
  const paragraphs = t.content.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const canTranslate = item.lang !== 'fr' && Boolean(item.titleFr);

  const goPrev = () => {
    if (!prev) return;
    setDir('prev');
    onNavigate(prev);
  };
  const goNext = () => {
    if (!next) return;
    setDir('next');
    onNavigate(next);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useScrollLock();
  useSwipe(panelRef, { onLeft: goNext, onRight: goPrev, ignore: '.reader-top' });

  // Remonte en haut à chaque nouvel article
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
    panelRef.current?.focus({ preventScroll: true });
  }, [item.id]);

  // Mobile : tirer l'image vers le bas pour fermer
  useEffect(() => {
    const el = mediaRef.current;
    const panel = panelRef.current;
    if (!el || !panel) return;
    let y0 = null;
    const start = (e) => {
      y0 = panel.scrollTop <= 0 ? e.touches[0].clientY : null;
    };
    const move = (e) => {
      if (y0 == null) return;
      const dy = Math.max(0, e.touches[0].clientY - y0);
      panel.style.transition = 'none';
      panel.style.transform = `translateY(${dy * 0.9}px)`;
    };
    const end = (e) => {
      if (y0 == null) return;
      const dy = e.changedTouches[0].clientY - y0;
      y0 = null;
      panel.style.transition = '';
      panel.style.transform = '';
      if (dy > 110) onClose();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
    };
  }, [onClose, item.id]);

  return (
    <div className={`reader-backdrop ${closing ? 'closing' : ''}`} onClick={onClose}>
      <div
        className={`reader ${closing ? 'closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t.title}
        ref={panelRef}
        tabIndex={-1}
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        style={tint(item)}
      >
        <div className="reader-top">
          <button className="glass" onClick={onClose} aria-label="Fermer (Échap)"><CloseIcon /></button>
          <div className="reader-tools">
            {canTranslate && (
              <div className="glass-seg" role="group" aria-label="Langue">
                <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button>
                <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')}>VO</button>
              </div>
            )}
            <button className={`glass ${isFav ? 'fav-on' : ''}`} onClick={() => onToggleFav(item)} aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={isFav}>
              <StarIcon filled={isFav} />
            </button>
            <button className="glass" onClick={goPrev} disabled={!prev} aria-label="Article précédent (←)"><ArrowLeft /></button>
            <button className="glass" onClick={goNext} disabled={!next} aria-label="Article suivant (→)"><ArrowRight /></button>
          </div>
        </div>

        <div key={item.id} className={`reader-content ${dir ?? ''}`}>
          <div className="reader-media" ref={mediaRef}>
            <span className="reader-grip" aria-hidden />
            <Cover item={item} className="reader-cover" eager />
            <div className="reader-shade" />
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
              {next && (
                <button className="reader-next" onClick={goNext}>
                  <span>Article suivant</span>
                  <strong>{texts(next, lang).title}</strong>
                  <ArrowRight />
                </button>
              )}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
