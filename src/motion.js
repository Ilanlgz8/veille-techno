import { useEffect } from 'react';
import { flushSync } from 'react-dom';

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lance une mise à jour avec une transition fluide (View Transitions API).
 * `before` / `after` permettent de nommer les éléments qui se "transforment" l'un en l'autre.
 * Si le navigateur ne la gère pas, la mise à jour se fait simplement sans animation.
 */
export function withTransition(update, { before, after } = {}) {
  if (!document.startViewTransition || reduceMotion()) {
    update();
    return;
  }
  before?.();
  const t = document.startViewTransition(() => {
    flushSync(update);
    after?.();
  });
  t.ready.catch(() => {});
  t.updateCallbackDone.catch(() => {});
  t.finished.catch(() => {}).finally(() => {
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
