import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, normalize, searchText, texts, timeAgo } from './lib.js';
import { SearchIcon, TopicIcon } from './Icons.jsx';
import { Chip, Cover, tint } from './Cards.jsx';

const TOPICS = Object.entries(CATEGORIES);

/** Recherche instantanée façon ⌘K : on tape, on navigue aux flèches, Entrée ouvre. */
export default function SearchPalette({ items, lang, now, onOpen, go, onClose }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const results = useMemo(() => {
    const words = normalize(q.trim()).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return items.filter((it) => {
      const hay = searchText(it);
      return words.every((w) => hay.includes(w));
    }).slice(0, 30);
  }, [q, items]);

  // Sans recherche : raccourcis vers les sujets
  const entries = q.trim()
    ? results.map((it) => ({ type: 'item', it }))
    : TOPICS.map(([id, t]) => ({ type: 'topic', id, t }));

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (e) => {
    if (!e) return;
    onClose();
    if (e.type === 'item') setTimeout(() => onOpen(e.it), 30);
    else go(e.id);
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, entries.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      choose(entries[active]);
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Recherche" onMouseDown={(e) => e.stopPropagation()}>
        <label className="palette-input">
          <SearchIcon />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Rechercher un sujet, une techno, une source…" aria-label="Rechercher" />
          <kbd>Échap</kbd>
        </label>

        <div className="palette-list" ref={listRef}>
          {!q.trim() && <p className="palette-hint">Aller à un sujet</p>}
          {q.trim() && !results.length && <p className="palette-empty">Aucun article pour « {q} »</p>}
          {q.trim() && results.length > 0 && <p className="palette-hint">{results.length} résultat{results.length > 1 ? 's' : ''}</p>}

          {entries.map((e, i) =>
            e.type === 'topic' ? (
              <button key={e.id} className={`palette-row topic ${i === active ? 'on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => choose(e)} style={{ '--c': e.t.from, '--c2': e.t.to }}>
                <span className="palette-icon"><TopicIcon name={e.t.icon} /></span>
                <span className="palette-title">{e.t.title}</span>
                <span className="palette-sub">{e.t.desc}</span>
              </button>
            ) : (
              <button key={e.it.id} className={`palette-row ${i === active ? 'on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => choose(e)} style={tint(e.it)}>
                <Cover item={e.it} />
                <span className="palette-text">
                  <span className="palette-title">{texts(e.it, lang).title}</span>
                  <span className="palette-sub">
                    <Chip item={e.it} /> {e.it.source} · {timeAgo(e.it.date, now)}
                  </span>
                </span>
              </button>
            )
          )}
        </div>
        <div className="palette-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
          <span><kbd>Entrée</kbd> ouvrir</span>
        </div>
      </div>
    </div>
  );
}
