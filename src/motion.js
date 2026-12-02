import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import Lenis from 'lenis';

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lance une mise à jour avec une transition fluide (View Transitions API).
 * `before` / `after` permettent de nommer les éléments qui se "transforment" l'un en l'autre.
 * Si le navigateur ne la gère pas, la mise à jour se fait simplement sans animation.
 */
export function withTransition(update, { before, after, dir } = {}) {
  if (!document.startViewTransition || reduceMotion()) {
    update();
    return;
  }
  if (dir) document.documentElement.dataset.vtDir = dir; // sens du glissement
  before?.();
  const t = document.startViewTransition(() => {
    flushSync(update);
    after?.();
  });
  t.ready.catch(() => {});
  t.updateCallbackDone.catch(() => {});
  t.finished.catch(() => {}).finally(() => {
    delete document.documentElement.dataset.vtDir;
    document.querySelectorAll('[data-vt]').forEach((el) => {
      el.style.viewTransitionName = '';
      el.removeAttribute('data-vt');
    });
  });
}

/** Donne un nom de transition à la couverture d'une carte (pour l'effet carte → lecture). */
export function nameCover(id) {
  const el = document.querySelector(`[data-id="${CSS.escape(id)}"] .cover`);
  if (el) {
    el.style.viewTransitionName = 'vt-cover';
    el.setAttribute('data-vt', '');
  }
  return el;
}

/** Les éléments .reveal apparaissent en douceur quand ils arrivent à l'écran. */
export function useReveal(deps) {
  useEffect(() => {
    const els = [...document.querySelectorAll('.reveal:not(.in)')];
    if (reduceMotion() || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        let i = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.style.setProperty('--d', `${Math.min(i++, 8) * 60}ms`);
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Effet 3D + reflet lumineux qui suit la souris sur les éléments .tilt */
export function useTilt() {
  useEffect(() => {
    if (reduceMotion() || matchMedia('(hover: none)').matches) return;
    let current = null;
    const reset = (el) => {
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
      el.classList.remove('tilting');
    };
    const onMove = (e) => {
      const el = e.target.closest?.('.tilt');
      if (current && current !== el) reset(current);
      current = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.classList.add('tilting');
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      el.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
      el.style.setProperty('--ry', `${(x - 0.5) * 9}deg`);
    };
    const onLeave = () => current && reset(current);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);
}

/** Position de défilement (0 → n px) dans une variable CSS, pour la parallaxe. */
export function useScrollVar() {
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => document.documentElement.style.setProperty('--scroll', String(window.scrollY)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
}

// ---------------------------------------------------------------------
// Défilement fluide (Lenis) — ordinateur uniquement, le tactile garde son défilement natif
// ---------------------------------------------------------------------

let lenis = null;

export function useSmoothScroll() {
  useEffect(() => {
    if (reduceMotion() || matchMedia('(hover: none)').matches) return;
    lenis = new Lenis({ lerp: 0.14, smoothWheel: true, autoRaf: true }); // 0.14 : fluide mais réactif (pas d'effet "en retard")
    return () => {
      lenis?.destroy();
      lenis = null;
    };
  }, []);
}

export function scrollToTop(smooth = true) {
  if (lenis) lenis.scrollTo(0, { immediate: !smooth, duration: 1.1 });
  else window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
}

/** Bloque le défilement de la page (fenêtres ouvertes par-dessus). */
export function useScrollLock() {
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    lenis?.stop();
    return () => {
      document.body.style.overflow = overflow;
      lenis?.start();
    };
  }, []);
}

// ---------------------------------------------------------------------
// Gestes : balayer à gauche / à droite
// ---------------------------------------------------------------------
export function useSwipe(ref, { onLeft, onRight, ignore = '' }) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x0 = null;
    let y0 = 0;
    let t0 = 0;
    const start = (e) => {
      if (e.touches.length !== 1 || (ignore && e.target.closest(ignore))) {
        x0 = null;
        return;
      }
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      t0 = Date.now();
    };
    const end = (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Date.now() - t0 > 700 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (dx < 0) onLeft?.();
      else onRight?.();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchend', end);
    };
  }, [ref, onLeft, onRight, ignore]);
}

// ---------------------------------------------------------------------
// Installation sur l'écran d'accueil (Chrome / Edge / Android)
// ---------------------------------------------------------------------
export function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null);
  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setPrompt(e);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  if (!prompt) return null;
  return async () => {
    prompt.prompt();
    await prompt.userChoice.catch(() => {});
    setPrompt(null);
  };
}

/**
 * Affiche tout de suite (sans leur animation) les éléments .reveal déjà visibles à l'écran.
 * Utilisé pendant le glissement entre sections : la nouvelle page arrive complète.
 */
export function revealInView() {
  const h = window.innerHeight;
  const shown = [];
  document.querySelectorAll('.reveal:not(.in)').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < h && r.bottom > 0) {
      el.style.transition = 'none';
      el.classList.add('in');
      shown.push(el);
    }
  });
  if (shown.length) {
    void document.body.offsetHeight; // applique l'état final immédiatement
    requestAnimationFrame(() => shown.forEach((el) => (el.style.transition = '')));
  }
}
