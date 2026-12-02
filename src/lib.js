import { useEffect, useState } from 'react';

export const CATEGORIES = {
  web: { label: 'Web', color: '#2f6bff' },
  ia: { label: 'IA', color: '#8b5cf6' },
  mobile: { label: 'Mobile', color: '#0ea371' },
  securite: { label: 'Sécurité', color: '#e5484d' },
  general: { label: 'Général', color: '#e08a00' },
};

export const PERIODS = [
  { id: '24h', label: 'Dernières 24 h', ms: 864e5 },
  { id: '7j', label: '7 derniers jours', ms: 7 * 864e5 },
  { id: '30j', label: '30 derniers jours', ms: 30 * 864e5 },
];

export const PAGE_SIZE = 36;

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

export const longDate = (date) =>
  new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Minuscules + sans accents, pour une recherche tolérante. */
export const normalize = (s = '') => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Textes à afficher selon la langue choisie (traduction si dispo). */
export function texts(item, lang) {
  const fr = lang === 'fr' && item.lang !== 'fr';
  const translated = fr && Boolean(item.titleFr);
  return {
    translated,
    title: translated ? item.titleFr : item.title,
    summary: (fr && item.summaryFr) || item.summary || '',
    // en FR, on préfère un texte plus court mais traduit à un texte long en anglais
    content: (fr && (item.contentFr || item.summaryFr)) || item.content || item.summary || '',
  };
}
