import { useEffect, useRef } from 'react';
import { CATEGORIES, longDate, texts } from './lib.js';
import { ArrowLeft, ArrowRight, CloseIcon, ExternalIcon, StarIcon } from './Icons.jsx';
import { Cover } from './Cards.jsx';

/** Vue lecture : grande image, texte de l'article et lien vers l'original. */
export default function Reader({ item, lang, setLang, isFav, onToggleFav, onClose, prev, next, onNavigate }) {
  const panelRef = useRef(null);
  const t = texts(item, lang);
  const cat = CATEGORIES[item.category] ?? CATEGORIES.general;
  const paragraphs = t.content.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const canTranslate = item.lang !== 'fr' && Boolean(item.titleFr);

  // Clavier : Échap pour fermer, flèches pour naviguer
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && prev) onNavigate(prev);
      else if (e.key === 'ArrowRight' && next) onNavigate(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onNavigate, prev, next]);

  // Bloque le défilement de la page derrière
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  // Remonte en haut quand on change d'article
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
    panelRef.current?.focus();
  }, [item.id]);

  return (
    <div className="reader-backdrop" onClick={onClose}>
      <div
        className="reader"
        role="dialog"
        aria-modal="true"
        aria-label={t.title}
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reader-bar">
          <button className="icon-btn" onClick={onClose} aria-label="Fermer (Échap)">
            <CloseIcon />
          </button>
          <div className="reader-bar-right">
            {canTranslate && (
              <div className="switch" role="group" aria-label="Langue">
                <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button>
                <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')}>VO</button>
              </div>
            )}
            <button className={`icon-btn ${isFav ? 'fav-on' : ''}`} onClick={() => onToggleFav(item)} aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={isFav}>
              <StarIcon filled={isFav} />
            </button>
            <button className="icon-btn" onClick={() => prev && onNavigate(prev)} disabled={!prev} aria-label="Article précédent (←)">
              <ArrowLeft />
            </button>
            <button className="icon-btn" onClick={() => next && onNavigate(next)} disabled={!next} aria-label="Article suivant (→)">
              <ArrowRight />
            </button>
          </div>
        </div>

        <Cover item={item} className="reader-cover" eager />

        <article className="reader-body">
          <div className="meta">
            <span className="cat" style={{ color: cat.color }}>{cat.label}</span>
            <span className="dot-sep">·</span>
            <span className="src">{item.source}</span>
          </div>
          <h1 className="reader-title">{t.title}</h1>
          <p className="reader-date">{longDate(item.date)}</p>

          {paragraphs.length ? (
            <div className="reader-text">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          ) : (
            <p className="reader-empty">Pas d’aperçu disponible pour cet article.</p>
          )}

          <div className="reader-end">
            {t.translated && (
              <p className="reader-note">
                Traduit automatiquement.{' '}
                <button className="text-btn" onClick={() => setLang('vo')}>Voir la version originale</button>
              </p>
            )}
            <a className="cta" href={item.link} target="_blank" rel="noopener noreferrer">
              Lire l’article complet sur {item.source} <ExternalIcon />
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
