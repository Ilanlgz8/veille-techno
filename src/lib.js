import { useEffect, useState } from 'react';

/** Sujets : libellé, description, dégradé et icône. */
export const CATEGORIES = {
  web: {
    label: 'Dev Web',
    title: 'Développement web',
    desc: 'Frameworks, outils et bonnes pratiques du développement web.',
    color: '#3b82f6',
    from: '#3b82f6',
    to: '#06b6d4',
    icon: 'code',
  },
  ia: {
    label: 'IA',
    title: 'Intelligence artificielle',
    desc: 'Modèles, agents et nouveautés de l’IA.',
    color: '#8b5cf6',
    from: '#8b5cf6',
    to: '#ec4899',
    icon: 'sparkles',
  },
  mobile: {
    label: 'Mobile',
    title: 'Mobile',
    desc: 'Android, iOS, React Native et tout l’écosystème mobile.',
    color: '#10b981',
    from: '#10b981',
    to: '#14b8a6',
    icon: 'phone',
  },
  securite: {
    label: 'Cybersécurité',
    title: 'Cybersécurité',
    desc: 'Failles, attaques et bonnes pratiques de sécurité.',
    color: '#ef4444',
    from: '#ef4444',
    to: '#f97316',
    icon: 'shield',
  },
  general: {
    label: 'Tech & actu',
    title: 'Tech & actu',
    desc: 'L’actu tech, les tendances et les sujets qui font parler.',
    color: '#f59e0b',
    from: '#f59e0b',
    to: '#f43f5e',
    icon: 'news',
  },
};

export const catOf = (item) => CATEGORIES[item.category] ?? CATEGORIES.general;
export const gradient = (c, angle = 135) => `linear-gradient(${angle}deg, ${c.from}, ${c.to})`;

export const PERIODS = [
  { id: '24h', label: '24 heures', ms: 864e5 },
  { id: '7j', label: '7 jours', ms: 7 * 864e5 },
  { id: '30j', label: '30 jours', ms: 30 * 864e5 },
];

export const PAGE_SIZE = 24;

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

/** Petite icône du site de la source (service public de Google). */
export function faviconUrl(site) {
  try {
    return `https://www.google.com/s2/favicons?domain=${new URL(site).hostname}&sz=64`;
  } catch {
    return null;
  }
}
