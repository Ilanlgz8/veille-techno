import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, FAVS, HOME, PAGE_SIZE, PERIODS, catOf, gradient, greeting, shortTime, texts, timeAgo } from './lib.js';
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BoltIcon, EyeOffIcon, SearchIcon, StarIcon, TopicIcon } from './Icons.jsx';
import { Card, Chip, Cover, Feature, Mini, SourceLabel, tint } from './Cards.jsx';
import { Counter, SlidingTabs } from './ui.jsx';

const TOPICS = Object.entries(CATEGORIES);
export const paletteOf = (section) => CATEGORIES[section] ?? (section === 'favs' ? FAVS : HOME);

// ======================================================================
// Décor : fond aurore aux couleurs de la section, lueur souris, progression
// ======================================================================
export function Background({ section }) {
  const p = paletteOf(section);
  return (
    <div className="bg" aria-hidden style={{ '--b1': p.bg[0], '--b2': p.bg[1], '--b3': p.bg[2] }}>
      <i /><i /><i /><i />
      <div className="bg-grain" />
    </div>
  );
}

export function CursorGlow({ section }) {
  const ref = useRef(null);
  useEffect(() => {
    if (matchMedia('(hover: none)').matches) return;
    let raf = 0;
    const onMove = (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => ref.current?.style.setProperty('transform', `translate(${e.clientX}px, ${e.clientY}px)`));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  return <div className="cursor-glow" ref={ref} style={{ '--glow': paletteOf(section).glow }} aria-hidden />;
}

export function ScrollProgress({ section }) {
  const ref = useRef(null);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      ref.current?.style.setProperty('transform', `scaleX(${max > 0 ? scrollY / max : 0})`);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return <div className="progress" ref={ref} style={{ background: gradient(paletteOf(section), 90) }} aria-hidden />;
}

export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(scrollY > 900);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button className={`to-top ${show ? 'show' : ''}`} onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Revenir en haut">
      <ArrowUp />
    </button>
  );
}

// ======================================================================
// Navigation
// ======================================================================
export function Nav({ section, go, counts, favList, lang, setLang, openPalette }) {
  const tabs = [
    { id: 'home', label: 'Pour toi', icon: <TopicIcon name="home" />, bg: gradient(HOME, 120) },
    ...TOPICS.map(([id, t]) => ({ id, label: t.label, icon: <TopicIcon name={t.icon} />, bg: gradient(t, 120) })),
    { id: 'favs', label: 'Favoris', icon: <StarIcon />, count: favList.length, bg: gradient(FAVS, 120) },
  ];
  return (
    <header className="nav" style={{ '--glow': paletteOf(section).glow }}>
      <button className="logo" onClick={() => go('home')} aria-label="Accueil">
        <span className="logo-mark">V</span>
        <span className="logo-text">Veille</span>
      </button>
      <SlidingTabs tabs={tabs} active={section} onChange={go} className="nav-tabs" />
      <button className="nav-search" onClick={openPalette} aria-label="Rechercher">
        <SearchIcon />
        <span>Rechercher</span>
        <kbd>/</kbd>
      </button>
      <div className="lang" role="group" aria-label="Langue">
        <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')} title="Articles traduits en français">FR</button>
        <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')} title="Version originale">VO</button>
      </div>
      <span className="nav-unread" title="Articles non lus sur la période"><b><Counter value={counts.unread} /></b> non lus</span>
    </header>
  );
}

// ======================================================================
// Barre de filtres (période, source, non lus)
// ======================================================================
function Filters({ period, setPeriod, unreadOnly, setUnreadOnly, children }) {
  return (
    <div className="filters reveal">
      <div className="seg">
        {PERIODS.map((p) => (
          <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>{p.label}</button>
        ))}
      </div>
      {children}
      <button className={`toggle ${unreadOnly ? 'on' : ''}`} onClick={() => setUnreadOnly(!unreadOnly)} aria-pressed={unreadOnly}>
        <EyeOffIcon /> Non lus uniquement
      </button>
    </div>
  );
}

// ======================================================================
// Accueil
// ======================================================================
export function HomePage(c) {
  const { data, pool, counts, go, props, withImage, lang, now } = c;
  const featured = withImage(pool).slice(0, 5);
  const used = new Set(featured.map((it) => it.id));

  return (
    <>
      <section className="intro">
        <p className="kicker"><span className="live" /> {greeting()} · {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="mega">
          L’essentiel de la <span className="mega-grad">tech</span>,<br />en français.
        </h1>
        <p className="lead">
          <strong><Counter value={counts.unread} /></strong> articles non lus · <strong>{data.sources.filter((s) => s.ok).length}</strong> sources · mis à jour {timeAgo(data.generatedAt, now)}
        </p>
      </section>

      {featured.length > 0 && <Carousel items={featured} props={props} lang={lang} />}

      <Ticker items={pool.slice(0, 14)} props={props} lang={lang} />

      <section className="block">
        <BlockHead kicker="Explorer" title="Choisis ton sujet" />
        <div className="tiles">
          {TOPICS.map(([id, t], i) => {
            const items = pool.filter((it) => it.category === id);
            return (
              <button key={id} className="tile reveal tilt" style={{ '--c': t.from, '--c2': t.to, '--glow': t.glow, '--d': `${i * 70}ms` }} onClick={() => go(id)}>
                <span className="tile-bg" />
                <span className="tile-icon"><TopicIcon name={t.icon} /></span>
                <span className="tile-count"><Counter value={items.length} /> <small>articles</small></span>
                <span className="tile-title">{t.title}</span>
                <span className="tile-heads">
                  {items.slice(0, 2).map((it) => <span key={it.id}>{texts(it, lang).title}</span>)}
                </span>
                <span className="tile-go"><ArrowUpRight /></span>
              </button>
            );
          })}
        </div>
      </section>

      <Filters {...c} />

      {TOPICS.map(([id, t]) => {
        const row = pool.filter((it) => it.category === id && !used.has(it.id));
        if (!row.length) return null;
        const sorted = withImage(row.slice(0, 10));
        return (
          <section key={id} className="block topic-block" style={{ '--c': t.from, '--c2': t.to, '--glow': t.glow }}>
            <BlockHead kicker={`${row.length} articles`} title={t.title} icon={t.icon} onMore={() => go(id)} />
            <div className="topic-layout">
              <Feature {...props(sorted[0])} />
              <div className="topic-list">
                {sorted.slice(1, 5).map((it, i) => <Mini key={it.id} {...props(it)} index={i} />)}
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
}

function BlockHead({ kicker, title, icon, onMore }) {
  return (
    <div className="block-head reveal">
      {icon && <span className="block-icon"><TopicIcon name={icon} /></span>}
      <div>
        <p className="block-kicker">{kicker}</p>
        <h2 className="block-title">{title}</h2>
      </div>
      {onMore && (
        <button className="more-link" onClick={onMore}>
          Tout voir <ArrowRight />
        </button>
      )}
    </div>
  );
}

/** Bandeau "En continu" : les derniers titres qui défilent. */
function Ticker({ items, props, lang }) {
  if (!items.length) return null;
  const row = (dup) =>
    items.map((it) => {
      const p = props(it);
      return (
        <button key={`${dup}-${it.id}`} className="tick" onClick={() => p.onOpen(it)} tabIndex={dup ? -1 : 0} style={tint(it)}>
          <i />
          <time>{shortTime(it.date)}</time>
          <span>{texts(it, lang).title}</span>
        </button>
      );
    });
  return (
    <div className="ticker reveal" aria-label="En continu">
      <span className="ticker-label"><BoltIcon /> En continu</span>
      <div className="ticker-track">
        <div className="ticker-move">
          {row(0)}
          <span aria-hidden className="ticker-dup">{row(1)}</span>
        </div>
      </div>
    </div>
  );
}

// ======================================================================
// Page d'un sujet
// ======================================================================
export function TopicPage(c) {
  const { section, list, pool, sources, sourceId, setSourceId, props, withImage, lang, visible, setVisible, markAllRead } = c;
  const t = CATEGORIES[section];
  const all = pool.filter((it) => it.category === section);
  const topicSources = sources
    .filter((s) => s.category === section)
    .map((s) => ({ ...s, n: all.filter((it) => it.sourceId === s.id).length }));
  const shown = sourceId ? list.filter((it) => it.sourceId === sourceId) : list;
  const featured = withImage(shown).slice(0, 5);
  const used = new Set(featured.map((it) => it.id));

  return (
    <>
      <section className="topic-hero" style={{ '--c': t.from, '--c2': t.to, '--glow': t.glow }}>
        <span className="topic-hero-icon"><TopicIcon name={t.icon} /></span>
        <p className="kicker">Sujet</p>
        <h1 className="mega topic-mega">{t.title}</h1>
        <p className="lead">{t.desc}</p>
        <div className="topic-stats">
          <div><strong><Counter value={all.length} /></strong><span>articles</span></div>
          <div><strong><Counter value={topicSources.length} /></strong><span>sources</span></div>
          <div><strong><Counter value={all.filter((it) => !props(it).isRead).length} /></strong><span>non lus</span></div>
          <button className="ghost" onClick={markAllRead}>Tout marquer comme lu</button>
        </div>
      </section>

      <div className="source-chips reveal">
        <button className={!sourceId ? 'on' : ''} onClick={() => setSourceId('')} style={{ '--c': t.from, '--c2': t.to }}>Toutes</button>
        {topicSources.filter((s) => s.n > 0 || s.id === sourceId).map((s) => (
          <button key={s.id} className={sourceId === s.id ? 'on' : ''} onClick={() => setSourceId(sourceId === s.id ? '' : s.id)} style={{ '--c': t.from, '--c2': t.to }}>
            <SourceLabel item={{ source: s.name }} site={s.site} />
            <small>{s.n}</small>
          </button>
        ))}
      </div>

      {featured.length > 0 && <Carousel items={featured} props={props} lang={lang} />}

      <Filters {...c} />
      <Grid title="Tous les articles" list={shown.filter((it) => !used.has(it.id))} props={props} visible={visible} setVisible={setVisible} />
    </>
  );
}

// ======================================================================
// Favoris
// ======================================================================
export function FavsPage({ list, props, visible, setVisible }) {
  return (
    <>
      <section className="topic-hero" style={{ '--c': FAVS.from, '--c2': FAVS.to, '--glow': FAVS.glow }}>
        <span className="topic-hero-icon"><StarIcon /></span>
        <p className="kicker">Ta collection</p>
        <h1 className="mega topic-mega">Favoris</h1>
        <p className="lead">Les articles que tu as gardés de côté, même après leur disparition du flux.</p>
      </section>
      <Grid title="Gardés pour plus tard" list={list} props={props} visible={visible} setVisible={setVisible} empty={['Aucun favori pour l’instant', 'Touche l’étoile d’un article pour le retrouver ici.']} />
    </>
  );
}

export function Grid({ title, list, props, visible, setVisible, empty }) {
  return (
    <section className="block">
      <div className="grid-head reveal">
        <h2>{title}</h2>
        <span>{list.length}</span>
      </div>
      {!list.length ? (
        <div className="empty reveal">
          <h3>{empty?.[0] ?? 'Rien ici pour le moment'}</h3>
          <p>{empty?.[1] ?? 'Essaie une autre période ou retire un filtre.'}</p>
        </div>
      ) : (
        <>
          <div className="grid">{list.slice(0, visible).map((it) => <Card key={it.id} {...props(it)} />)}</div>
          {visible < list.length && (
            <button className="load-more" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              Afficher plus <small>({list.length - visible})</small>
            </button>
          )}
        </>
      )}
    </section>
  );
}

// ======================================================================
// Carrousel plein écran
// ======================================================================
function Carousel({ items, props, lang }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = items.length;

  useEffect(() => setI(0), [items[0]?.id]);
  useEffect(() => {
    if (paused || n < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), 6500);
    return () => clearTimeout(t);
  }, [i, paused, n]);

  const item = items[i] ?? items[0];
  const p = props(item);
  const t = texts(item, lang);

  return (
    <section className="hero reveal" style={tint(item)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carrousel">
      {items.map((it, k) => (
        <div key={it.id} className={`slide ${k === i ? 'on' : ''}`} data-id={k === i ? it.id : undefined} aria-hidden={k !== i}>
          <Cover item={it} eager={k === 0} />
        </div>
      ))}
      <div className="hero-shade" />
      <div className="hero-tint" />
      <button className="hit" onClick={() => p.onOpen(item)} aria-label={`Lire : ${t.title}`} />

      <div className="hero-text" key={item.id}>
        <div className="hero-tags">
          <span className="hero-label">À la une</span>
          <Chip item={item} solid />
        </div>
        <h2>{t.title}</h2>
        <p>{t.summary}</p>
        <div className="hero-meta">
          <SourceLabel item={item} site={p.site} />
          <span>·</span>
          <time>{timeAgo(item.date, p.now)}</time>
        </div>
      </div>

      <div className="hero-thumbs">
        {items.map((it, k) => (
          <button key={it.id} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Article ${k + 1}`} style={tint(it)}>
            <Cover item={it} />
            <span className="bar"><span key={`${i}-${paused}`} className={k === i && !paused ? 'run' : ''} /></span>
          </button>
        ))}
      </div>
      <div className="hero-arrows">
        <button onClick={() => setI((i - 1 + n) % n)} aria-label="Précédent"><ArrowLeft /></button>
        <button onClick={() => setI((i + 1) % n)} aria-label="Suivant"><ArrowRight /></button>
      </div>
    </section>
  );
}

// ======================================================================
// Pied de page
// ======================================================================
export function Footer({ go, data, now }) {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <button className="logo" onClick={() => go('home')}>
            <span className="logo-mark">V</span>
            <span className="logo-text">Veille</span>
          </button>
          <p>L’actu tech du monde entier, triée et traduite en français, mise à jour toutes les 2 heures.</p>
        </div>
        <nav>
          {TOPICS.map(([id, t]) => (
            <button key={id} onClick={() => go(id)} style={{ '--c': t.from, '--c2': t.to }}>
              <TopicIcon name={t.icon} /> {t.label}
            </button>
          ))}
        </nav>
        {data && <p className="footer-sync">Dernière mise à jour {timeAgo(data.generatedAt, now)} · {data.sources.length} sources</p>}
      </div>
    </footer>
  );
}

export { catOf };
