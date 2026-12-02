import { useEffect, useState } from 'react';

export const CATEGORIES = {
  web: { label: 'Web', color: '#3ef2ff' },
  ia: { label: 'IA', color: '#a78bfa' },
  mobile: { label: 'Mobile', color: '#4ade80' },
  securite: { label: 'Sécurité', color: '#fb7185' },
  general: { label: 'Général', color: '#fbbf24' },
};

export const PERIODS = [
  { id: '24h', label: '24 h', ms: 864e5 },
  { id: '7j', label: '7 j', ms: 7 * 864e5 },
  { id: '30j', label: '30 j', ms: 30 * 864e5 },
];

export const PAGE_SIZE = 60;

/** useState synchronisé avec localStorage (tolérant si le stockage est indisponible). */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* stockage plein ou bloqué */
    }
  }, [key, value]);
  return [value, setValue];
}

const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const UNITS = [
  ['year', 31536000],
  ['month', 2592000],
  ['week', 604800],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
];

export function timeAgo(date, now) {
  const diff = (new Date(date).getTime() - now) / 1000;
  for (const [unit, sec] of UNITS) {
    if (Math.abs(diff) >= sec) return rtf.format(Math.round(diff / sec), unit);
  }
  return "à l'instant";
}

/** Minuscules + sans accents, pour une recherche tolérante. */
export const normalize = (s = '') =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
