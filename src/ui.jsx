import { useLayoutEffect, useRef, useState } from 'react';

/** Onglets avec un indicateur qui glisse sous l'onglet actif. */
export function SlidingTabs({ tabs, active, onChange, className = '' }) {
  const wrap = useRef(null);
  const [ind, setInd] = useState({ left: 0, width: 0, bg: '' });

  useLayoutEffect(() => {
    const measure = () => {
      const el = wrap.current?.querySelector(`[data-tab="${active}"]`);
      if (!el) return setInd((s) => ({ ...s, width: 0 }));
      const tab = tabs.find((t) => t.id === active);
      setInd({ left: el.offsetLeft, width: el.offsetWidth, bg: tab?.bg ?? '' });
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (wrap.current) ro.observe(wrap.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [active, tabs]);

  return (
    <div className={`stabs ${className}`} ref={wrap} role="tablist">
      <span className="stabs-ind" style={{ transform: `translateX(${ind.left}px)`, width: ind.width, background: ind.bg || undefined }} aria-hidden />
      {tabs.map((t) => (
        <button key={t.id} data-tab={t.id} role="tab" aria-selected={active === t.id} className={active === t.id ? 'on' : ''} onClick={() => onChange(t.id)}>
          {t.icon}
          <span>{t.label}</span>
          {t.count > 0 && <small>{t.count}</small>}
        </button>
      ))}
    </div>
  );
}

/** Nombre qui s'anime de 0 jusqu'à sa valeur. */
export function Counter({ value }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(0);
  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value);
    const start = performance.now();
    let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / 700);
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown}</>;
}
