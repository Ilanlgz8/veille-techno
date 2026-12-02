// Récupère tous les flux RSS de sources.json, traduit en français les articles anglais
// (Google Traduction gratuit par défaut, DeepL si DEEPL_API_KEY est défini) et écrit public/data/feed.json
// Usage : npm run fetch
import Parser from 'rss-parser';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const OUT_DIR = new URL('public/data/', ROOT);
const OUT_FILE = new URL('feed.json', OUT_DIR);

const MAX_PER_SOURCE = 25;    // articles gardés par flux et par passage
const MAX_AGE_DAYS = 30;      // historique conservé
const MAX_ITEMS = 800;        // plafond total
const SUMMARY_LEN = 260;
const FETCH_TIMEOUT = 20_000; // délai max par flux (ms)

// Traduction DeepL (offre gratuite : 500 000 caractères / mois)
const DEEPL_KEY = process.env.DEEPL_API_KEY?.trim();
const DEEPL_URL = process.env.DEEPL_API_URL || (DEEPL_KEY?.endsWith(':fx')
  ? 'https://api-free.deepl.com/v2/translate'
  : 'https://api.deepl.com/v2/translate');
const MONTHLY_BUDGET = 450_000; // marge de sécurité sous les 500 000
const BATCH = 40;               // textes par requête (DeepL accepte 50 max)

const sources = JSON.parse(await readFile(new URL('sources.json', ROOT), 'utf8'));
const sourceById = new Map(sources.map((s) => [s.id, s]));

const parser = new Parser({
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumb'],
    ],
  },
});

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

function cleanText(input = '') {
  const text = String(input)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > SUMMARY_LEN ? text.slice(0, SUMMARY_LEN).replace(/\s+\S*$/, '') + '…' : text;
}

function findImage(item) {
  if (item.enclosure?.url && /^image\//.test(item.enclosure.type ?? 'image/')) return item.enclosure.url;
  const media = item.mediaContent?.find((m) => m?.$?.url && (!m.$.medium || m.$.medium === 'image'));
  if (media) return media.$.url;
  if (item.mediaThumb?.$?.url) return item.mediaThumb.$.url;
  const match = /<img[^>]+src=["']([^"']+)["']/i.exec(item['content:encoded'] ?? item.content ?? '');
  return match?.[1] ?? null;
}

async function fetchSource(src) {
  // fetch natif + AbortSignal : la connexion est vraiment coupée en cas de lenteur
  const res = await fetch(src.url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; VeilleTechno/1.0; lecteur RSS personnel)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const feed = await parser.parseString(await res.text());

  return (feed.items ?? []).slice(0, MAX_PER_SOURCE).flatMap((item) => {
    const link = item.link ?? item.guid;
    if (!link || !item.title) return [];
    const date = new Date(item.isoDate ?? item.pubDate ?? Date.now());
    return [{
      id: hash(link),
      title: cleanText(item.title),
      link,
      sourceId: src.id,
      source: src.name,
      category: src.category,
      lang: src.lang ?? 'en',
      date: isNaN(date) ? new Date().toISOString() : date.toISOString(),
      summary: cleanText(item.contentSnippet ?? item.summary ?? item.content ?? ''),
      image: findImage(item),
    }];
  });
}

async function deepl(texts) {
  const res = await fetch(DEEPL_URL, {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${DEEPL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texts, target_lang: 'FR' }),
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 456) throw new Error('quota DeepL atteint');
  if (!res.ok) throw new Error(`DeepL HTTP ${res.status}`);
  const data = await res.json();
  return data.translations.map((t) => t.text);
}

/** Google Traduction gratuit (sans clé). Service non officiel : en cas d'échec, l'article reste en VO. */
async function google(text) {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=fr&dt=t&q=' +
    encodeURIComponent(text);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Google Traduction HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.[0])) throw new Error('Google Traduction : réponse inattendue');
  return data[0].map((segment) => segment?.[0] ?? '').join('');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Réessaie jusqu'à 3 fois avec une pause croissante (1 s, 3 s, 6 s). */
async function withRetry(fn) {
  let lastError;
  for (const wait of [0, 1000, 3000, 6000]) {
    if (wait) await sleep(wait);
    try {
      return await fn();
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

const GOOGLE_MAX_PER_RUN = 250; // ~3 min max par passage, le reste au passage suivant
const GOOGLE_PAUSE = 150;       // ms entre deux requêtes, pour ne pas se faire bloquer

/** Traduit les articles anglais pas encore traduits, du plus récent au plus ancien. */
async function translate(items, usage) {
  let todo = items.filter((it) => it.lang !== 'fr' && !it.titleFr);
  if (!todo.length) return console.log('Traduction : rien de nouveau.');
  if (DEEPL_KEY) return translateDeepl(todo, usage);

  todo = todo.slice(0, GOOGLE_MAX_PER_RUN);
  console.log(`Traduction via Google Traduction : ${todo.length} articles à traduire…`);
  let done = 0;
  let failedInARow = 0;
  let firstError = null;

  for (const it of todo) {
    try {
      // article par article : une erreur n'empêche plus de traduire les autres
      const titleFr = await withRetry(() => google(it.title));
      await sleep(GOOGLE_PAUSE);
      const summaryFr = it.summary ? await withRetry(() => google(it.summary)) : undefined;
      await sleep(GOOGLE_PAUSE);
      it.titleFr = titleFr;
      if (summaryFr) it.summaryFr = summaryFr;
      done++;
      failedInARow = 0;
      if (done === 1) console.log(`  ex. « ${it.title} » → « ${titleFr} »`);
      if (done % 25 === 0) console.log(`  … ${done}/${todo.length}`);
    } catch (e) {
      firstError ??= e.message;
      if (++failedInARow >= 5) {
        console.log(`Traduction arrêtée après 5 échecs de suite : ${e.message}`);
        break;
      }
    }
  }
  if (firstError) console.log(`Première erreur rencontrée : ${firstError}`);
  console.log(`Traduction : ${done}/${todo.length} articles traduits (les autres le seront au prochain passage).`);
}

async function translateDeepl(todo, usage) {
  console.log(`Traduction via DeepL : ${todo.length} articles à traduire…`);
  let done = 0;
  for (let i = 0; i < todo.length; i += BATCH / 2) {
    const chunk = todo.slice(i, i + BATCH / 2);
    const texts = chunk.flatMap((it) => (it.summary ? [it.title, it.summary] : [it.title]));
    const chars = texts.reduce((n, t) => n + t.length, 0);
    if (usage.chars + chars > MONTHLY_BUDGET) {
      console.log(`Traduction : budget DeepL mensuel atteint (${usage.chars} caractères).`);
      break;
    }
    try {
      const out = await withRetry(() => deepl(texts));
      let k = 0;
      for (const it of chunk) {
        it.titleFr = out[k++];
        if (it.summary) it.summaryFr = out[k++];
      }
      usage.chars += chars;
      done += chunk.length;
    } catch (e) {
      console.log(`Traduction DeepL interrompue : ${e.message}`);
      break;
    }
  }
  console.log(`Traduction : ${done} articles traduits (${usage.chars} caractères DeepL ce mois-ci).`);
}

// ---------- Programme ----------

// Ancien fichier : garde l'historique et les traductions déjà payées en caractères
let previous = { items: [] };
try {
  previous = JSON.parse(await readFile(OUT_FILE, 'utf8'));
  if (previous.demo) previous = { items: [] };
} catch { /* premier lancement */ }

const results = await Promise.allSettled(sources.map(fetchSource));

const sourceStatus = sources.map((src, i) => {
  const r = results[i];
  const ok = r.status === 'fulfilled';
  console.log(`${ok ? '✓' : '✗'} ${src.name.padEnd(22)} ${ok ? `${r.value.length} articles` : r.reason?.message}`);
  return { id: src.id, name: src.name, category: src.category, site: src.site, ok, count: ok ? r.value.length : 0 };
});

if (sourceStatus.every((s) => !s.ok)) {
  console.error('Aucun flux récupéré : fichier non modifié.');
  process.exit(1);
}

const byId = new Map();
for (const item of previous.items ?? []) {
  byId.set(item.id, { ...item, lang: item.lang ?? sourceById.get(item.sourceId)?.lang ?? 'en' });
}
for (const r of results) {
  if (r.status !== 'fulfilled') continue;
  for (const item of r.value) {
    const old = byId.get(item.id);
    // on garde la traduction si le texte d'origine n'a pas changé
    if (old?.titleFr && old.title === item.title) {
      item.titleFr = old.titleFr;
      if (old.summaryFr && old.summary === item.summary) item.summaryFr = old.summaryFr;
      else if (item.summary) delete item.titleFr; // résumé modifié : on retraduit les deux
    }
    byId.set(item.id, item);
  }
}

const limit = Date.now() - MAX_AGE_DAYS * 864e5;
const items = [...byId.values()]
  .filter((it) => new Date(it.date).getTime() >= limit && new Date(it.date).getTime() <= Date.now() + 864e5)
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, MAX_ITEMS);

const month = new Date().toISOString().slice(0, 7);
const usage = previous.translation?.month === month ? { ...previous.translation } : { month, chars: 0 };
await translate(items, usage);

// N'écrit le fichier que si quelque chose a changé (évite un commit + un déploiement inutiles)
const same =
  JSON.stringify(items) === JSON.stringify(previous.items) &&
  JSON.stringify(sourceStatus) === JSON.stringify(previous.sources);

if (same) {
  console.log('Rien de nouveau.');
} else {
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(
    OUT_FILE,
    JSON.stringify({ generatedAt: new Date().toISOString(), demo: false, translation: usage, sources: sourceStatus, items })
  );
  console.log(`→ ${items.length} articles écrits dans public/data/feed.json`);
}

process.exit(0); // ferme toute connexion restée ouverte
