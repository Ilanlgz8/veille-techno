import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, PAGE_SIZE, PERIODS, useStoredState } from './lib.js';
import { revealInView, scrollToTop, useReveal, useSmoothScroll, useSwipe, useTilt, withTransition } from './motion.js';
import { Background, BackToTop, CursorGlow, FavsPage, Footer, HomePage, MobileBar, Nav, ScrollProgress, TopicPage } from './Aurora.jsx';
import Reader from './Reader.jsx';
import SearchPalette from './SearchPalette.jsx';
import { AlertesPage } from './Alertes.jsx';

const DATA_URL = `${import.meta.env.BASE_URL}data/feed.json`;
// Ordre des sections, pour le sens des transitions et les gestes
const ORDER = ['alertes', 'home', ...Object.keys(CATEGORIES), 'favs'];
const hashId = () => (location.hash.startsWith('#a-') ? location.hash.slice(3) : null);

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  // section : 'home' | 'favs' | id d'un sujet
  const [section, setSection] = useState('home');
  const sectionRef = useRef(section);
  sectionRef.current = section;
  const mainRef = useRef(null);
  const [sourceId, setSourceId] = useState('');
  const [period, setPeriod] = useStoredState('vt:period', '7j');
  const [unreadOnly, setUnreadOnly] = useStoredState('vt:unreadOnly', false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [lang, setLang] = useStoredState('vt:lang', 'fr');
  const [theme, setTheme] = useStoredState('vt:theme', 'dark'); // 'dark' | 'journal'
  const [readIds, setReadIds] = useStoredState('vt:read', []);
  const [favs, setFavs] = useStoredState('vt:favs', {});
  const [prevVisit] = useState(() => {
    try {
      return Number(localStorage.getItem('vt:lastVisit')) || 0;
    } catch {
      return 0;
    }
  });

  const [openId, setOpenId] = useState(hashId);
  const [alertItems, setAlertItems] = useState([]); // articles de « Mes alertes » ouverts en lecture
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(0);
  const openIdRef = useRef(openId);
  openIdRef.current = openId;
  const pushedRef = useRef(false);
  const readSet = useMemo(() => new Set(readIds), [readIds]);

  useEffect(() => {
    fetch(DATA_URL, { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
    try {
      localStorage.setItem('vt:lastVisit', String(Date.now()));
    } catch {
      /* ignore */
    }
  }, []);

  // Thème : sombre ou journal (couleurs du navigateur sur mobile comprises)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'journal' ? '#f4efe6' : '#05050c');
  }, [theme]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // ---------- Lecture d'un article : le panneau glisse, la page recule derrière ----------
  const showArticle = useCallback((id) => {
    const current = openIdRef.current;
    clearTimeout(closeTimer.current);
    if (id === current) {
      setClosing(false); // rouvert pendant la fermeture : on annule la sortie
      return;
    }
    if (id) {
      if (!current) document.documentElement.style.setProperty('--sy', `${window.scrollY}px`);
      setClosing(false);
      setOpenId(id);
    } else if (current) {
      // on joue l'animation de sortie, puis on retire le panneau
      setClosing(true);
      closeTimer.current = setTimeout(() => {
        setOpenId(null);
        setClosing(false);
      }, 380);
    }
  }, []);

  useEffect(() => {
    const onPop = () => showArticle(hashId());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [showArticle]);

  // Raccourcis : "/" ou ⌘K / Ctrl+K pour chercher
  useEffect(() => {
    const onKey = (e) => {
      const typing = /input|textarea|select/i.test(document.activeElement?.tagName ?? '');
      if (((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) && !openIdRef.current) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [section, sourceId, period, unreadOnly]);

  const go = useCallback((s) => {
    const from = ORDER.indexOf(sectionRef.current);
    const to = ORDER.indexOf(s);
    if (from === to) return scrollToTop();
    withTransition(
      () => {
        setSection(s);
        setSourceId('');
        scrollToTop(false); // la nouvelle page arrive en haut, l'ancienne glisse depuis sa position
      },
      { dir: to > from ? 'next' : 'prev', after: revealInView }
    );
  }, []);

  // Balayer l'écran (mobile) pour passer au sujet suivant / précédent
  const swipeNext = useCallback(() => {
    const i = ORDER.indexOf(sectionRef.current);
    if (i < ORDER.length - 1) go(ORDER[i + 1]);
  }, [go]);
  const swipePrev = useCallback(() => {
    const i = ORDER.indexOf(sectionRef.current);
    if (i > 0) go(ORDER[i - 1]);
  }, [go]);
  useSwipe(mainRef, { onLeft: swipeNext, onRight: swipePrev, ignore: '.tiles, .ticker, .ed-front, .hero, .source-chips, .seg, .filters, .al-axes, .al-carousel, .al-rail-track' });

  // ---------- Données ----------
  const items = data?.items ?? [];
  const sources = data?.sources ?? [];
  const siteOf = useMemo(() => Object.fromEntries(sources.map((s) => [s.id, s.site])), [sources]);
  const periodMs = PERIODS.find((p) => p.id === period)?.ms ?? Infinity;
  const favList = useMemo(() => Object.values(favs).sort((a, b) => b.date.localeCompare(a.date)), [favs]);

  const recent = useMemo(() => items.filter((it) => now - new Date(it.date).getTime() <= periodMs), [items, now, periodMs]);
  const pool = useMemo(() => (unreadOnly ? recent.filter((it) => !readSet.has(it.id)) : recent), [recent, unreadOnly, readSet]);

  const counts = useMemo(() => {
    const c = { unread: 0 };
    for (const it of recent) if (!readSet.has(it.id)) c.unread++;
    for (const it of pool) c[it.category] = (c[it.category] ?? 0) + 1;
    return c;
  }, [recent, pool, readSet]);

  const list = useMemo(() => {
    if (section === 'favs') return favList;
    if (CATEGORIES[section]) return pool.filter((it) => it.category === section);
    return pool;
  }, [section, favList, pool]);

  // ---------- Actions ----------
  const markRead = useCallback((id) => setReadIds((ids) => (ids.includes(id) ? ids : [id, ...ids].slice(0, 4000))), [setReadIds]);
  const toggleRead = useCallback(
    (id) => setReadIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids].slice(0, 4000))),
    [setReadIds]
  );
  const toggleFav = useCallback(
    (item) =>
      setFavs((f) => {
        const next = { ...f };
        if (next[item.id]) delete next[item.id];
        else next[item.id] = item;
        return next;
      }),
    [setFavs]
  );
  const markAllRead = () => setReadIds((ids) => [...new Set([...list.map((it) => it.id), ...ids])].slice(0, 4000));

  const allById = useMemo(() => {
    const m = new Map(items.map((it) => [it.id, it]));
    for (const f of favList) if (!m.has(f.id)) m.set(f.id, f);
    for (const a of alertItems) if (!m.has(a.id)) m.set(a.id, a);
    return m;
  }, [items, favList, alertItems]);
  const openItem = openId ? allById.get(openId) : null;

  const open = useCallback(
    (item) => {
      markRead(item.id);
      if (hashId()) history.replaceState(null, '', `#a-${item.id}`);
      else {
        history.pushState(null, '', `#a-${item.id}`);
        pushedRef.current = true;
      }
      showArticle(item.id);
    },
    [markRead, showArticle]
  );
  const close = useCallback(() => {
    if (pushedRef.current) {
      pushedRef.current = false;
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      showArticle(null);
    }
  }, [showArticle]);

  // Précédent / suivant dans la lecture : dans la liste de la page en cours
  const nav = section === 'home' ? pool : section === 'alertes' ? alertItems : list;
  const idx = openItem ? nav.findIndex((it) => it.id === openItem.id) : -1;
  const prev = idx > 0 ? nav[idx - 1] : null;
  const next = idx >= 0 && idx < nav.length - 1 ? nav[idx + 1] : null;

  const props = useCallback(
    (it) => ({
      item: it,
      site: siteOf[it.sourceId],
      now,
      lang,
      isRead: readSet.has(it.id),
      isFav: Boolean(favs[it.id]),
      isNew: prevVisit > 0 && new Date(it.date).getTime() > prevVisit,
      onOpen: open,
      onToggleRead: toggleRead,
      onToggleFav: toggleFav,
    }),
    [siteOf, now, lang, readSet, favs, prevVisit, open, toggleRead, toggleFav]
  );

  // Ouvrir une alerte depuis l'accueil : même vue lecture que l'onglet « Mes alertes »
  const onReadAlert = useCallback((item, list) => {
    setAlertItems(list);
    open(item);
  }, [open]);

  const withImage = (arr) => [...arr.filter((it) => it.image), ...arr.filter((it) => !it.image)];

  useReveal([section, visible, data, sourceId, period, unreadOnly]);
  useTilt();
  useSmoothScroll();

  const ctx = {
    data, now, pool, list, counts, sources, favList, section, go, sourceId, setSourceId, period, setPeriod,
    unreadOnly, setUnreadOnly, visible, setVisible, lang, props, withImage, markAllRead, onReadAlert,
  };

  return (
    <div className={`app ${openItem && !closing ? 'reading' : ''}`}>
      <Background section={section} />
      <CursorGlow section={section} />
      <ScrollProgress section={section} />
      <Nav
        section={section}
        go={go}
        counts={counts}
        favList={favList}
        lang={lang}
        setLang={setLang}
        period={period}
        setPeriod={setPeriod}
        unreadOnly={unreadOnly}
        setUnreadOnly={setUnreadOnly}
        theme={theme}
        setTheme={setTheme}
        openPalette={() => setPaletteOpen(true)}
      />

      <main className="main" ref={mainRef}>
        {error && (
          <div className="empty">
            <h3>Impossible de charger les articles</h3>
            <p>({error})</p>
          </div>
        )}
        {!data && !error && section !== 'alertes' && <div className="loader" aria-label="Chargement"><span /><span /><span /></div>}
        {data && section === 'home' && <HomePage {...ctx} />}
        {data && CATEGORIES[section] && <TopicPage {...ctx} />}
        {data && section === 'favs' && <FavsPage {...ctx} />}
        {section === 'alertes' && (
          <AlertesPage
            now={now}
            onRead={(item, list) => {
              setAlertItems(list);
              open(item);
            }}
          />
        )}
      </main>

      <Footer go={go} data={data} now={now} />
      <BackToTop />
      <MobileBar section={section} go={go} counts={counts} favList={favList} openPalette={() => setPaletteOpen(true)} />

      {paletteOpen && <SearchPalette items={items} lang={lang} now={now} onOpen={open} go={go} onClose={() => setPaletteOpen(false)} />}

      {openItem && (
        <Reader
          item={openItem}
          site={siteOf[openItem.sourceId] ?? openItem.siteUrl}
          lang={lang}
          setLang={setLang}
          isFav={Boolean(favs[openItem.id])}
          onToggleFav={toggleFav}
          onClose={close}
          prev={prev}
          next={next}
          onNavigate={open}
          closing={closing}
        />
      )}
    </div>
  );
}
