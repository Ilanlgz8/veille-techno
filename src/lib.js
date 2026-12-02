import { useEffect, useState } from 'react';

/**
 * Sujets : chacun a son univers de couleurs.
 * from/to = dégradé principal, glow = halo, bg = couleurs du fond animé.
 */
export const CATEGORIES = {
  web: {
    label: 'Dev Web',
    title: 'Développement web',
    desc: 'Frameworks, outils et bonnes pratiques pour construire le web.',
    color: '#38bdf8',
    from: '#3b82f6',
    to: '#22d3ee',
    glow: '#38bdf8',
    bg: ['#1d4ed8', '#0891b2', '#4f46e5'],
    icon: 'code',
  },
  ia: {
    label: 'IA',
    title: 'Intelligence artificielle',
    desc: 'Modèles, agents et tout ce qui bouge dans l’IA.',
    color: '#c084fc',
    from: '#a855f7',
    to: '#ec4899',
    glow: '#d946ef',
    bg: ['#7e22ce', '#db2777', '#4f46e5'],
    icon: 'sparkles',
  },
  mobile: {
    label: 'Mobile',
    title: 'Mobile',
    desc: 'Android, iOS, React Native et tout l’écosystème mobile.',
    color: '#4ade80',
    from: '#22c55e',
    to: '#14b8a6',
    glow: '#34d399',
    bg: ['#15803d', '#0d9488', '#65a30d'],
    icon: 'phone',
  },
  securite: {
    label: 'Cybersécurité',
    title: 'Cybersécurité',
    desc: 'Failles, attaques et bonnes pratiques pour rester protégé.',
    color: '#fb7185',
    from: '#f43f5e',
    to: '#f97316',
    glow: '#fb7185',
    bg: ['#be123c', '#c2410c', '#7c2d12'],
    icon: 'shield',
  },
  general: {
    label: 'Tech & actu',
    title: 'Tech & actu',
    desc: 'L’actu tech, les tendances et les sujets qui font parler.',
    color: '#fbbf24',
    from: '#f59e0b',
    to: '#f472b6',
    glow: '#fbbf24',
    bg: ['#b45309', '#db2777', '#9333ea'],
    icon: 'news',
  },
};

/** Couleurs de l'accueil et des favoris. */
export const HOME = { from: '#7c3aed', to: '#06b6d4', glow: '#8b5cf6', bg: ['#6d28d9', '#0891b2', '#db2777'] };
export const FAVS = { from: '#f59e0b', to: '#ef4444', glow: '#f59e0b', bg: ['#b45309', '#be123c', '#7c3aed'] };

// item.palette : couleurs et nom fournis par l'article lui-même (onglet « Mes alertes »)
export const catOf = (item) => CATEGORIES[item.category] ?? item.palette ?? CATEGORIES.general;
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

export const shortTime = (date) => new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** Minuscules + sans accents, pour une recherche tolérante. */
export const normalize = (s = '') => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export const searchText = (it) =>
  normalize(`${it.title} ${it.titleFr ?? ''} ${it.summary} ${it.summaryFr ?? ''} ${it.source} ${CATEGORIES[it.category]?.label ?? ''}`);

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

export function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
}
