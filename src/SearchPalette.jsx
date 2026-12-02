import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, normalize, searchText, texts, timeAgo, useStoredState } from './lib.js';
import { ArrowRight, CloseIcon, SearchIcon, TopicIcon } from './Icons.jsx';
import { Chip, Cover, tint } from './Cards.jsx';
import { useScrollLock } from './motion.js';

const TOPICS = Object.entries(CATEGORIES);
const SUGGESTIONS = ['React', 'IA', 'Android', 'Faille', 'Apple', 'Python', 'GitHub', 'Agent'];

/** Met en évidence les mots recherchés dans un texte. */
function Highlight({ text, words }) {
  if (!words.length) return text;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`(${escaped.join('|')})`, 'gi'));
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>));
}

/** Recherche instantanée façon ⌘K : on tape, on navigue aux flèches, Entrée ouvre. */
export default function SearchPalette({ items, lang, now, onOpen, go, onClose }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useStoredState('vt:recentSearches', []);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useScrollLock();
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const words = useMemo(() => q.trim().split(/\s+/).filter((w) => w.length > 1), [q]);
  const results = useMemo(() => {
    const ws = normalize(q.trim()).split(/\s+/).filter(Boolean);
    if (!ws.length) return [];
    return items.filter((it) => ws.every((w) => searchText(it).includes(w))).slice(0, 40);
  }, [q, items]);

  const searching = q.trim().length > 0;
  const entries = searching ? results.map((it) => ({ type: 'item', it })) : TOPICS.map(([id, t]) => ({ type: 'topic', id, t }));

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.palette-row.on')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const remember = () => {
    const term = q.trim();
    if (term.length < 2) return;
    const next = [term, ...recent.filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem('vt:recentSearches', JSON.stringify(next)); // tout de suite : la fenêtre se ferme juste après
    } catch {
      /* ignore */
    }
  };

  const choose = (e) => {
    if (!e) return;
    remember();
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

  const fill = (term) => {
    setQ(term);
    inputRef.current?.focus();
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Recherche" onMouseDown={(e) => e.stopPropagation()}>
        <label className="palette-input">
          <span className="pi-icon"><SearchIcon /></span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Rechercher un article, une techno, une source…"
            aria-label="Rechercher"
            autoComplete="off"
            spellCheck="false"
          />
          {q ? (
            <button className="pi-clear" onClick={() => fill('')} aria-label="Effacer"><CloseIcon /></button>
          ) : (
            <kbd>Échap</kbd>
          )}
        </label>

        <div className="palette-list" ref={listRef} data-lenis-prevent>
          {!searching && (
            <>
              {recent.length > 0 && (
                <div className="palette-group">
                  <div className="palette-hint">
                    Recherches récentes
                    <button className="pg-clear" onClick={() => setRecent([])}>Effacer</button>
                  </div>
                  <div className="palette-chips">
                    {recent.map((r) => <button key={r} className="pchip recent" onClick={() => fill(r)}>{r}</button>)}
                  </div>
                </div>
              )}
              <div className="palette-group">
                <p className="palette-hint">Suggestions</p>
                <div className="palette-chips">
                  {SUGGESTIONS.map((s) => <button key={s} className="pchip" onClick={() => fill(s)}>{s}</button>)}
                </div>
              </div>
              <p className="palette-hint">Aller à un sujet</p>
            </>
          )}

          {searching && !results.length && (
            <div className="palette-empty">
              <span className="pe-icon"><SearchIcon /></span>
              <strong>Aucun article pour « {q} »</strong>
              <span>Essaie un autre mot, ou une période plus longue dans les réglages.</span>
            </div>
          )}
          {searching && results.length > 0 && (
            <p className="palette-hint">{results.length === 40 ? '40+' : results.length} résultat{results.length > 1 ? 's' : ''}</p>
          )}

          {entries.map((e, i) =>
            e.type === 'topic' ? (
              <button
                key={e.id}
                className={`palette-row topic ${i === active ? 'on' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(e)}
                style={{ '--c': e.t.from, '--c2': e.t.to, '--glow': e.t.glow }}
              >
                <span className="palette-icon"><TopicIcon name={e.t.icon} /></span>
                <span className="palette-text">
                  <span className="palette-title">{e.t.title}</span>
                  <span className="palette-sub">{e.t.desc}</span>
                </span>
                <ArrowRight className="palette-go" />
              </button>
            ) : (
              <button key={e.it.id} className={`palette-row ${i === active ? 'on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => choose(e)} style={tint(e.it)}>
                <Cover item={e.it} />
                <span className="palette-text">
                  <span className="palette-title"><Highlight text={texts(e.it, lang).title} words={words} /></span>
                  <span className="palette-sub">
                    <Chip item={e.it} /> {e.it.source} · {timeAgo(e.it.date, now)}
                  </span>
                </span>
                <ArrowRight className="palette-go" />
              </button>
            )
          )}
        </div>

        <div className="palette-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
          <span><kbd>Entrée</kbd> ouvrir</span>
          <span><kbd>Échap</kbd> fermer</span>
        </div>
      </div>
    </div>
  );
}
