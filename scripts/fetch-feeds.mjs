// Récupère tous les flux RSS de sources.json et écrit public/data/feed.json
// Usage : npm run fetch
import Parser from 'rss-parser';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const OUT_DIR = new URL('public/data/', ROOT);
const OUT_FILE = new URL('feed.json', OUT_DIR);

const MAX_PER_SOURCE = 25; // articles gardés par flux et par passage
const MAX_AGE_DAYS = 30;   // historique conservé
const MAX_ITEMS = 800;     // plafond total
const SUMMARY_LEN = 260;

const sources = JSON.parse(await readFile(new URL('sources.json', ROOT), 'utf8'));

const parser = new Parser({
  timeout: 15000,
  headers: { 'User-Agent': 'VeilleTechno/1.0 (lecteur RSS personnel)' },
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
  const feed = await parser.parseURL(src.url);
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
      date: isNaN(date) ? new Date().toISOString() : date.toISOString(),
      summary: cleanText(item.contentSnippet ?? item.summary ?? item.content ?? ''),
      image: findImage(item),
    }];
  });
}

// Ancien fichier (pour garder l'historique même quand un article sort du flux)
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

const limit = Date.now() - MAX_AGE_DAYS * 864e5;
const byId = new Map();
for (const item of previous.items ?? []) byId.set(item.id, item);
for (const r of results) if (r.status === 'fulfilled') for (const item of r.value) byId.set(item.id, item);

const items = [...byId.values()]
  .filter((it) => new Date(it.date).getTime() >= limit && new Date(it.date).getTime() <= Date.now() + 864e5)
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, MAX_ITEMS);

// N'écrit le fichier que si quelque chose a changé (évite un commit + un déploiement inutiles)
const same =
  JSON.stringify(items) === JSON.stringify(previous.items) &&
  JSON.stringify(sourceStatus) === JSON.stringify(previous.sources);

if (same) {
  console.log('Rien de nouveau.');
} else {
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), demo: false, sources: sourceStatus, items }));
  console.log(`→ ${items.length} articles écrits dans public/data/feed.json`);
}
