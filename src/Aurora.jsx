import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, FAVS, HOME, PAGE_SIZE, PERIODS, catOf, gradient, greeting, shortTime, texts, timeAgo } from './lib.js';
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BoltIcon, DownloadIcon, EyeOffIcon, SearchIcon, SlidersIcon, StarIcon, TopicIcon } from './Icons.jsx';
import { Card, Chip, Cover, Feature, Mini, SourceLabel, tint } from './Cards.jsx';
import { Counter, SlidingTabs } from './ui.jsx';
import { scrollToTop, useInstallPrompt, useScrollLock, useSwipe } from './motion.js';
import { ALERTES, BellIcon } from './Alertes.jsx';

const TOPICS = Object.entries(CATEGORIES);
export const paletteOf = (section) => CATEGORIES[section] ?? (section === 'favs' ? FAVS : section === 'alertes' ? ALERTES : HOME);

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
    <button className={`to-top ${show ? 'show' : ''}`} onClick={() => scrollToTop()} aria-label="Revenir en haut">
      <ArrowUp />
    </button>
  );
}

// ======================================================================
// Navigation : se réduit puis se cache quand on descend, revient quand on remonte
// ======================================================================
export function Nav({ section, go, counts, favList, lang, setLang, openPalette, period, setPeriod, unreadOnly, setUnreadOnly }) {
  const [mode, setMode] = useState('top'); // top | compact | hidden
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    let last = scrollY;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = scrollY;
        const dy = y - last;
        if (y < 40) setMode('top');
        else if (dy > 4 && y > 260) setMode('hidden');
        else if (dy < -4) setMode('compact');
        else if (y >= 40) setMode((m) => (m === 'top' ? 'compact' : m));
        last = y;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const tabs = [
    { id: 'home', label: 'Pour toi', icon: <TopicIcon name="home" />, bg: gradient(HOME, 120) },
    ...TOPICS.map(([id, t]) => ({ id, label: t.label, icon: <TopicIcon name={t.icon} />, bg: gradient(t, 120) })),
    { id: 'favs', label: 'Favoris', icon: <StarIcon />, count: favList.length, bg: gradient(FAVS, 120) },
    { id: 'alertes', label: 'Alertes', icon: <BellIcon />, bg: gradient(ALERTES, 120) },
  ];
  const shown = menu ? (mode === 'top' ? 'top' : 'compact') : mode;

  return (
    <header className={`nav ${shown}`} style={{ '--glow': paletteOf(section).glow }} onFocusCapture={() => mode === 'hidden' && setMode('compact')}>
      <button className="logo" onClick={() => go('home')} aria-label="Accueil">
        <span className="logo-mark">V</span>
        <span className="logo-text">Veille</span>
      </button>
      <SlidingTabs tabs={tabs} active={section} onChange={go} className="nav-tabs" />
      <button className="nav-search" onClick={openPalette} aria-label="Rechercher">
        <span className="ns-icon"><SearchIcon /></span>
        <span className="ns-text">Rechercher…</span>
        <span className="ns-keys"><kbd>{/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></span>
      </button>
      <NavMenu
        open={menu}
        setOpen={setMenu}
        counts={counts}
        lang={lang}
        setLang={setLang}
        period={period}
        setPeriod={setPeriod}
        unreadOnly={unreadOnly}
        setUnreadOnly={setUnreadOnly}
      />
    </header>
  );
}

/** Menu des réglages : langue, période, non lus, installation. */
function NavMenu({ open, setOpen, counts, lang, setLang, period, setPeriod, unreadOnly, setUnreadOnly }) {
  const ref = useRef(null);
  const install = useInstallPrompt();

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  const label = PERIODS.find((p) => p.id === period)?.label ?? '';
  return (
    <div className="menu-wrap" ref={ref}>
      <button className={`menu-btn ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" aria-label="Réglages">
        <SlidersIcon />
        {counts.unread > 0 && <b>{counts.unread > 99 ? '99+' : counts.unread}</b>}
      </button>
      {open && (
        <div className="menu" role="dialog" aria-label="Réglages">
          <div className="menu-head">
            <strong><Counter value={counts.unread} /></strong>
            <span>articles non lus<br /><small>sur {label}</small></span>
          </div>

          <p className="menu-label">Langue des articles</p>
          <div className="menu-seg">
            <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>Français</button>
            <button className={lang === 'vo' ? 'on' : ''} onClick={() => setLang('vo')}>Version originale</button>
          </div>

          <p className="menu-label">Période</p>
          <div className="menu-seg">
            {PERIODS.map((p) => (
              <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>{p.label}</button>
            ))}
          </div>

          <button className={`menu-switch ${unreadOnly ? 'on' : ''}`} onClick={() => setUnreadOnly(!unreadOnly)} role="switch" aria-checked={unreadOnly}>
            <EyeOffIcon />
            <span>Non lus uniquement</span>
            <i aria-hidden />
          </button>

          {install && (
            <button className="menu-install" onClick={install}>
              <DownloadIcon /> Installer l’app
            </button>
          )}
          <p className="menu-tip"><kbd>/</kbd> ou <kbd>⌘K</kbd> pour rechercher</p>
        </div>
      )}
    </div>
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
  const ref = useRef(null);
  useSwipe(ref, { onLeft: () => setI((x) => (x + 1) % n), onRight: () => setI((x) => (x - 1 + n) % n) });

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
    <section className="hero reveal" ref={ref} style={tint(item)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carrousel">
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
  const install = useInstallPrompt();
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <button className="logo" onClick={() => go('home')}>
            <span className="logo-mark">V</span>
            <span className="logo-text">Veille</span>
          </button>
          <p>L’actu tech du monde entier, triée et traduite en français, mise à jour toutes les 2 heures.</p>
          {install && (
            <button className="install" onClick={install}>
              Installer l’app
            </button>
          )}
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


// ======================================================================
// Mobile : barre d'onglets en bas + feuille des sujets
// ======================================================================
export function MobileBar({ section, go, counts, favList, openPalette }) {
  const [sheet, setSheet] = useState(false);
  const isTopic = Boolean(CATEGORIES[section]);
  const p = paletteOf(section);
  const items = [
    { id: 'home', label: 'Accueil', icon: <TopicIcon name="home" />, on: section === 'home', action: () => go('home') },
    {
      id: 'topics',
      label: isTopic ? CATEGORIES[section].label : 'Sujets',
      icon: <TopicIcon name={isTopic ? CATEGORIES[section].icon : 'sparkles'} />,
      on: isTopic,
      action: () => setSheet(true),
    },
    { id: 'search', label: 'Recherche', icon: <SearchIcon />, on: false, action: openPalette },
    { id: 'favs', label: 'Favoris', icon: <StarIcon />, on: section === 'favs', action: () => go('favs'), badge: favList.length },
    { id: 'alertes', label: 'Alertes', icon: <BellIcon />, on: section === 'alertes', action: () => go('alertes') },
  ];
  return (
    <>
      <nav className="mobile-bar" style={{ '--c': p.from, '--c2': p.to, '--glow': p.glow }} aria-label="Navigation">
        {items.map((it) => (
          <button key={it.id} className={it.on ? 'on' : ''} onClick={it.action} aria-current={it.on ? 'page' : undefined}>
            <span className="mb-icon">
              {it.icon}
              {it.badge > 0 && <b>{it.badge}</b>}
            </span>
            <span className="mb-label">{it.label}</span>
          </button>
        ))}
      </nav>
      {sheet && (
        <TopicSheet
          counts={counts}
          section={section}
          onPick={(id) => {
            setSheet(false);
            go(id);
          }}
          onClose={() => setSheet(false)}
        />
      )}
    </>
  );
}

function TopicSheet({ counts, section, onPick, onClose }) {
  const ref = useRef(null);
  useScrollLock();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // glisser vers le bas pour fermer
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let y0 = null;
    const start = (e) => (y0 = e.touches[0].clientY);
    const move = (e) => {
      if (y0 == null) return;
      const dy = Math.max(0, e.touches[0].clientY - y0);
      el.style.transform = `translateY(${dy}px)`;
    };
    const end = (e) => {
      const dy = e.changedTouches[0].clientY - (y0 ?? 0);
      y0 = null;
      el.style.transform = '';
      if (dy > 90) onClose();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
    };
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-label="Choisir un sujet" onClick={(e) => e.stopPropagation()}>
        <span className="sheet-grip" aria-hidden />
        <p className="sheet-title">Sujets</p>
        {TOPICS.map(([id, t], i) => (
          <button
            key={id}
            className={`sheet-row ${section === id ? 'on' : ''}`}
            style={{ '--c': t.from, '--c2': t.to, '--glow': t.glow, '--d': `${i * 45}ms` }}
            onClick={() => onPick(id)}
          >
            <span className="sheet-icon"><TopicIcon name={t.icon} /></span>
            <span className="sheet-text">
              <strong>{t.title}</strong>
              <small>{t.desc}</small>
            </span>
            <span className="sheet-count">{counts[id] ?? 0}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
