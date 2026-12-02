// Onglet « Mes alertes » : récupère les flux RSS de tes alertes Google et écrit public/data/alerts.json
// Totalement séparé de fetch-feeds.mjs (autre fichier de données, autre Action).
//
// Les adresses des flux ne sont JAMAIS dans le dépôt :
//   - sur GitHub : secret ALERT_FEEDS (voir README)
//   - en local   : fichier alerts.local.json (ignoré par git)
// Format : [{ "id": "ia", "name": "IA", "url": "https://www.google.com/alerts/feeds/..." }, ...]
//
// Google Alertes ne fournit ni image ni texte : le script lit la page de chaque nouvel article
// (une seule fois) pour récupérer son image de partage (og:image) et un extrait lisible
// (affiché dans la vue lecture du site).
// La même info reprise par plusieurs médias n'est gardée qu'une fois (titres comparés).
//
// Usage : npm run fetch:alerts
import Parser from 'rss-parser';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const OUT_DIR = new URL('public/data/', ROOT);
const OUT_FILE = new URL('alerts.json', OUT_DIR);
const LOCAL_FILE = new URL('alerts.local.json', ROOT);

const MAX_AGE_DAYS = 30;     // historique conservé
const MAX_PER_AXE = 100;     // plafond par alerte
const FETCH_TIMEOUT = 20_000;

const PAGE_MAX_PER_RUN = 200; // pages d'articles lues par passage (le reste au suivant)
const PAGE_PARALLEL = 8;
const PAGE_TIMEOUT = 10_000;
const CONTENT_LEN = 1500;     // extrait affiché dans la vue lecture

// Requêtes Google modifiées le 2 déc. 2026 : on repart de zéro pour ces axes (l'ancien historique était trop bruyant).
// Ne s'applique qu'une fois : au passage suivant, le fichier est plus récent que la date.
const RESET = {
  ia: '2026-12-02T14:20:00Z',
  'developpement-web': '2026-12-02T14:20:00Z',
  react: '2026-12-02T14:20:00Z',
  'securite-web': '2026-12-02T14:20:00Z',
  'nouveautes-informatique': '2026-12-02T14:20:00Z',
};

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

// ---------- Liste des alertes ----------

async function loadFeeds() {
  const env = process.env.ALERT_FEEDS?.trim();
  if (env) return JSON.parse(env);
  try {
    return JSON.parse(await readFile(LOCAL_FILE, 'utf8'));
  } catch {
    console.error('Aucune alerte : définis le secret ALERT_FEEDS (GitHub) ou crée alerts.local.json (local).');
    process.exit(1);
  }
}

// ---------- Texte ----------

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

function decodeEntities(s = '') {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

// Google Alertes met les mots-clés en <b> et encode le HTML : on nettoie deux fois
const clean = (html = '') =>
  decodeEntities(
    decodeEntities(html)
      .replace(/<\/?(b|i|em|strong|sup|sub|span)\b[^>]*>/gi, '') // balises dans le texte : sans espace
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

/** HTML → texte en paragraphes séparés par une ligne vide. */
function htmlToParagraphs(html = '') {
  const text = decodeEntities(
    String(html)
      .replace(/<(script|style|figure|figcaption|pre|table|svg|iframe)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|blockquote|section|article)>/gi, '\n\n')
      .replace(/<[^>]*>/g, ' ')
  );
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 1)
    .join('\n\n');
}

/** Coupe proprement : on garde des paragraphes entiers, sinon on coupe en fin de phrase. */
function cut(text, max) {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastPara = slice.lastIndexOf('\n\n');
  if (lastPara > max * 0.6) return slice.slice(0, lastPara);
  const lastSentence = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (lastSentence > max * 0.6) return slice.slice(0, lastSentence + 1);
  return slice.replace(/\s+\S*$/, '') + '…';
}

/** Le lien d'une alerte passe par google.com/url?url=… : on garde la vraie adresse. */
function realLink(link) {
  try {
    const u = new URL(link);
    if (u.hostname.endsWith('google.com') && u.pathname === '/url') return u.searchParams.get('url') || link;
  } catch { /* lien invalide */ }
  return link;
}

const hostOf = (link) => {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

// ---------- Doublons ----------

/**
 * Clé d'un titre : sans le nom du site à la fin (« … - Le Monde », « … | RTS »), sans accents ni ponctuation.
 * Deux articles sur la même info reprise par plusieurs médias ont presque toujours la même clé.
 */
function titleKey(title) {
  const base = title.replace(/\s+[-|–—·]\s+[^|–—·]{2,40}$/, ''); // retire « - Source » (même « - Radio-Canada »)
  return base
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 7)
    .join(' ');
}

/** Garde un seul article par info (le plus récent, ou celui qui a une image). */
function dedupe(items) {
  const byKey = new Map();
  for (const it of items) {
    const words = titleKey(it.title);
    const key = words.split(' ').length >= 3 ? words : `id:${it.id}`; // titre trop court : pas de regroupement
    const kept = byKey.get(key);
    if (!kept) byKey.set(key, it);
    else if (!kept.image && it.image) byKey.set(key, { ...it, date: kept.date > it.date ? kept.date : it.date });
  }
  return [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// ---------- Récupération des alertes ----------

const parser = new Parser();

async function fetchAlert(feed) {
  const res = await fetch(feed.url, {
    headers: { 'User-Agent': UA, Accept: 'application/atom+xml, application/xml, text/xml, */*' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const parsed = await parser.parseString(await res.text());

  return (parsed.items ?? []).flatMap((item) => {
    const link = realLink(item.link ?? '');
    const title = clean(item.title);
    if (!link || !title) return [];
    const date = new Date(item.isoDate ?? item.pubDate ?? Date.now());
    return [{
      id: hash(`${feed.id}|${link}`),
      axe: feed.id,
      title,
      link,
      site: hostOf(link),
      summary: clean(item.content ?? item.contentSnippet ?? item.summary ?? ''),
      date: isNaN(date) ? new Date().toISOString() : date.toISOString(),
    }];
  });
}

// ---------- Page de l'article : image (og:image) + extrait lisible ----------

/** Lit la valeur d'une balise <meta> (property ou name), quel que soit l'ordre des attributs. */
function metaContent(html, key) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i');
  const tag = re.exec(html)?.[0];
  return tag ? decodeEntities(/content=["']([^"']+)["']/i.exec(tag)?.[1] ?? '').trim() : '';
}

async function readPage(item) {
  item.enriched = true; // on ne réessaie pas à chaque passage
  delete item.imageChecked; // ancien marqueur (avant l'extrait)
  const res = await fetch(item.link, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(PAGE_TIMEOUT),
  });
  if (!res.ok || !/html/i.test(res.headers.get('content-type') ?? '')) return { image: false, text: false };
  const html = (await res.text()).slice(0, 1_500_000);
  const found = { image: Boolean(item.image), text: false };

  // Image de partage
  if (!item.image) {
    const img = metaContent(html, 'og:image') || metaContent(html, 'og:image:url') || metaContent(html, 'twitter:image');
    try {
      const url = img && new URL(img, res.url || item.link);
      if (url && (url.protocol === 'https:' || url.protocol === 'http:')) {
        item.image = url.href;
        found.image = true;
      }
    } catch { /* adresse invalide */ }
  }

  // Extrait lisible (titre de l'article retiré, il est déjà affiché)
  try {
    const { document } = parseHTML(html);
    const article = new Readability(document, { charThreshold: 300 }).parse();
    if (article?.content) {
      const titles = [article.title, item.title].filter(Boolean).map((t) => t.replace(/\s+/g, ' ').trim().toLowerCase());
      const paras = htmlToParagraphs(article.content)
        .split('\n\n')
        .filter((p) => !titles.includes(p.toLowerCase()));
      const text = cut(paras.join('\n\n'), CONTENT_LEN);
      if (text.length > (item.summary?.length ?? 0) + 40) {
        item.content = text;
        found.text = true;
      }
    }
  } catch { /* page non lisible : on garde le résumé de Google */ }
  return found;
}

async function readPages(items) {
  const todo = items.filter((it) => !it.enriched).slice(0, PAGE_MAX_PER_RUN);
  if (!todo.length) return console.log('Pages d\'articles : rien de nouveau.');
  console.log(`Pages d'articles : lecture de ${todo.length} pages (image + extrait)…`);
  let images = 0;
  let texts = 0;
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: PAGE_PARALLEL }, async () => {
      while (queue.length) {
        const it = queue.shift();
        try {
          const f = await readPage(it);
          if (f.image) images++;
          if (f.text) texts++;
        } catch { /* site lent ou bloqué : on garde ce qu'on a */ }
      }
    })
  );
  console.log(`Pages d'articles : ${images} images et ${texts} extraits sur ${todo.length} pages.`);
}

// ---------- Programme ----------

const feeds = await loadFeeds();

let previous = { items: [] };
try {
  previous = JSON.parse(await readFile(OUT_FILE, 'utf8'));
} catch { /* premier lancement */ }

const results = await Promise.allSettled(feeds.map(fetchAlert));

const axes = feeds.map((f, i) => {
  const r = results[i];
  const ok = r.status === 'fulfilled';
  console.log(`${ok ? '✓' : '✗'} ${f.name.padEnd(26)} ${ok ? `${r.value.length} articles` : r.reason?.message}`);
  return { id: f.id, name: f.name, ok };
});

if (axes.every((a) => !a.ok)) {
  console.error('Aucune alerte récupérée : fichier non modifié.');
  process.exit(1);
}

// Fusion avec l'historique (Google ne garde que les derniers résultats dans le flux).
// Un article déjà connu garde son image et son extrait.
const prevDate = previous.generatedAt ?? '';
const byId = new Map(
  (previous.items ?? [])
    .filter((it) => !(RESET[it.axe] && prevDate < RESET[it.axe])) // purge unique après un changement de requête
    .map((it) => [it.id, it])
);
for (const r of results) {
  if (r.status !== 'fulfilled') continue;
  for (const it of r.value) {
    const old = byId.get(it.id);
    if (old?.enriched) {
      it.enriched = true;
      if (old.image) it.image = old.image;
      if (old.content) it.content = old.content;
    } else if (old?.image) {
      it.image = old.image; // image trouvée avant l'ajout de l'extrait : on la garde
    }
    byId.set(it.id, it);
  }
}

const ids = new Set(feeds.map((f) => f.id));
const limit = Date.now() - MAX_AGE_DAYS * 864e5;
const perAxe = {};
const items = dedupe([...byId.values()].filter((it) => ids.has(it.axe) && new Date(it.date).getTime() >= limit))
  .filter((it) => (perAxe[it.axe] = (perAxe[it.axe] ?? 0) + 1) <= MAX_PER_AXE);

await readPages(items);

for (const a of axes) a.count = items.filter((it) => it.axe === a.id).length;

if (JSON.stringify(items) === JSON.stringify(previous.items) && JSON.stringify(axes) === JSON.stringify(previous.axes)) {
  console.log('Rien de nouveau.');
} else {
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), axes, items }));
  console.log(`→ ${items.length} articles écrits dans public/data/alerts.json`);
}

process.exit(0);
