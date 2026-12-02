// Récupère les flux RSS de sources.json, complète chaque nouvel article (image + extrait plus long
// lu sur la page de l'article), traduit en français les articles anglais, puis écrit public/data/feed.json
// Traduction : Google Traduction gratuit par défaut, DeepL si DEEPL_API_KEY est défini.
// Usage : npm run fetch
import Parser from 'rss-parser';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const OUT_DIR = new URL('public/data/', ROOT);
const OUT_FILE = new URL('feed.json', OUT_DIR);

const MAX_PER_SOURCE = 25;    // articles gardés par flux et par passage
const MAX_AGE_DAYS = 30;      // historique conservé
const MAX_ITEMS = 800;        // plafond total
const SUMMARY_LEN = 260;      // résumé des cartes
const CONTENT_LEN = 1500;     // extrait affiché dans la vue lecture
const FETCH_TIMEOUT = 20_000; // délai max par flux (ms)

const ENRICH_MAX_PER_RUN = 300; // pages d'articles lues par passage
const ENRICH_PARALLEL = 6;
const ENRICH_TIMEOUT = 10_000;

const GOOGLE_MAX_PER_RUN = 200; // articles traduits par passage (le reste au suivant)
const GOOGLE_PAUSE = 150;       // ms entre deux requêtes

const DEEPL_KEY = process.env.DEEPL_API_KEY?.trim();
const DEEPL_URL = process.env.DEEPL_API_URL || (DEEPL_KEY?.endsWith(':fx')
  ? 'https://api-free.deepl.com/v2/translate'
  : 'https://api.deepl.com/v2/translate');
const MONTHLY_BUDGET = 450_000;

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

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

// ---------- Texte ----------

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&hellip;/g, '…')
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;/g, '"')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&');
}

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

const oneLine = (s) => s.replace(/\s+/g, ' ').trim();
const toSummary = (content) => cut(oneLine(content), SUMMARY_LEN);

// ---------- Flux RSS ----------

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
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const feed = await parser.parseString(await res.text());

  return (feed.items ?? []).slice(0, MAX_PER_SOURCE).flatMap((item) => {
    const link = item.link ?? item.guid;
    if (!link || !item.title) return [];
    const date = new Date(item.isoDate ?? item.pubDate ?? Date.now());
    // Hacker News ne met que des liens dans sa description : on ira lire la page
    const raw = src.id === 'hackernews' ? '' : item['content:encoded'] ?? item.content ?? item.summary ?? '';
    const content = cut(htmlToParagraphs(raw), CONTENT_LEN);
    return [{
      id: hash(link),
      title: oneLine(decodeEntities(item.title.replace(/<[^>]*>/g, ''))),
      link,
      sourceId: src.id,
      source: src.name,
      category: src.category,
      lang: src.lang ?? 'en',
      date: isNaN(date) ? new Date().toISOString() : date.toISOString(),
      summary: toSummary(content),
      content,
      image: findImage(item),
    }];
  });
}

// ---------- Page de l'article (image + extrait) ----------

async function enrich(item) {
  item.enriched = true; // on ne réessaie pas à chaque passage
  const res = await fetch(item.link, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(ENRICH_TIMEOUT),
  });
  if (!res.ok || !/html/i.test(res.headers.get('content-type') ?? '')) return false;
  const html = (await res.text()).slice(0, 1_500_000);
  const { document } = parseHTML(html);
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content')?.trim();

  if (!item.image) {
    const img = meta('meta[property="og:image"]') ?? meta('meta[name="twitter:image"]') ?? meta('meta[property="og:image:url"]');
    if (img) {
      try {
        item.image = new URL(img, res.url || item.link).href;
      } catch { /* URL invalide */ }
    }
  }

  if (item.content.length < 400) {
    let text = '';
    try {
      const article = new Readability(document, { charThreshold: 300 }).parse();
      if (article?.content) {
        const titles = [article.title, item.title].filter(Boolean).map((t) => oneLine(t).toLowerCase());
        const paras = htmlToParagraphs(article.content)
          .split('\n\n')
          .filter((p) => !titles.includes(p.toLowerCase())); // le titre est déjà affiché
        text = cut(paras.join('\n\n'), CONTENT_LEN);
      }
    } catch { /* page non lisible */ }
    const desc = decodeEntities(meta('meta[property="og:description"]') ?? meta('meta[name="description"]') ?? '');
    if (text.length > item.content.length) item.content = text;
    else if (desc.length > item.content.length) item.content = desc;
    item.summary = toSummary(item.content);
  }
  return true;
}

async function enrichAll(items) {
  const todo = items.filter((it) => !it.enriched && (!it.image || it.content.length < 400)).slice(0, ENRICH_MAX_PER_RUN);
  if (!todo.length) return console.log('Pages d\'articles : rien de nouveau.');
  console.log(`Pages d'articles : lecture de ${todo.length} articles (image + texte)…`);
  let ok = 0;
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: ENRICH_PARALLEL }, async () => {
      while (queue.length) {
        const it = queue.shift();
        try {
          if (await enrich(it)) ok++;
        } catch { /* site lent ou bloqué : on garde ce qu'on a */ }
      }
    })
  );
  // l'extrait a pu changer : on refera la traduction du texte
  for (const it of todo) if (it.contentFr && it.contentSrc !== it.content) delete it.contentFr;
  console.log(`Pages d'articles : ${ok}/${todo.length} lues.`);
}

// ---------- Traduction ----------

async function google(text) {
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=fr&dt=t&q=' + encodeURIComponent(text);
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Google Traduction HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.[0])) throw new Error('Google Traduction : réponse inattendue');
  return data[0].map((segment) => segment?.[0] ?? '').join('');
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
  return (await res.json()).translations.map((t) => t.text);
}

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

/** Textes encore à traduire pour un article : le titre et l'extrait (le résumé en découle). */
function pending(it) {
  const out = [];
  if (!it.titleFr) out.push(['titleFr', it.title]);
  if (it.content && !it.contentFr) out.push(['contentFr', it.content]);
  return out;
}

function applyTranslation(it, field, value) {
  it[field] = value;
  if (field === 'contentFr') {
    it.contentSrc = it.content; // pour savoir si l'extrait change plus tard
    it.summaryFr = toSummary(value);
  }
}

async function translate(items, usage) {
  const todo = items.filter((it) => it.lang !== 'fr' && pending(it).length);
  if (!todo.length) return console.log('Traduction : rien de nouveau.');

  if (DEEPL_KEY) {
    console.log(`Traduction via DeepL : ${todo.length} articles…`);
    for (const it of todo) {
      const jobs = pending(it);
      const chars = jobs.reduce((n, [, t]) => n + t.length, 0);
      if (usage.chars + chars > MONTHLY_BUDGET) {
        console.log('Traduction : budget DeepL mensuel atteint.');
        break;
      }
      try {
        const out = await withRetry(() => deepl(jobs.map(([, t]) => t)));
        jobs.forEach(([field], i) => applyTranslation(it, field, out[i]));
        usage.chars += chars;
      } catch (e) {
        console.log(`Traduction DeepL interrompue : ${e.message}`);
        break;
      }
    }
    return;
  }

  const batch = todo.slice(0, GOOGLE_MAX_PER_RUN);
  console.log(`Traduction via Google Traduction : ${batch.length}/${todo.length} articles…`);
  let done = 0;
  let failedInARow = 0;
  let firstError = null;
  for (const it of batch) {
    try {
      for (const [field, text] of pending(it)) {
        applyTranslation(it, field, await withRetry(() => google(text)));
        await sleep(GOOGLE_PAUSE);
      }
      done++;
      failedInARow = 0;
      if (done % 25 === 0) console.log(`  … ${done}/${batch.length}`);
    } catch (e) {
      firstError ??= e.message;
      if (++failedInARow >= 5) {
        console.log(`Traduction arrêtée après 5 échecs de suite : ${e.message}`);
        break;
      }
    }
  }
  if (firstError) console.log(`Première erreur rencontrée : ${firstError}`);
  console.log(`Traduction : ${done}/${batch.length} articles traduits${todo.length > batch.length ? ' (la suite au prochain passage)' : ''}.`);
}

// ---------- Programme ----------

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

// Fusion : un article déjà connu garde ce qui a été fait (page lue, traductions)
const byId = new Map();
for (const item of previous.items ?? []) {
  byId.set(item.id, {
    ...item,
    content: item.content ?? item.summary ?? '',
    lang: item.lang ?? sourceById.get(item.sourceId)?.lang ?? 'en',
  });
}
for (const r of results) {
  if (r.status !== 'fulfilled') continue;
  for (const item of r.value) {
    const old = byId.get(item.id);
    if (old) {
      // on garde l'image / l'extrait trouvés sur la page s'ils sont meilleurs
      item.image ??= old.image;
      if (old.content.length > item.content.length) {
        item.content = old.content;
        item.summary = old.summary;
      }
      item.enriched = old.enriched;
      if (old.title === item.title && old.titleFr) item.titleFr = old.titleFr;
      if (old.contentFr && (old.contentSrc ?? old.content) === item.content) {
        item.contentFr = old.contentFr;
        item.contentSrc = item.content;
        item.summaryFr = old.summaryFr;
      }
    }
    byId.set(item.id, item);
  }
}

const limit = Date.now() - MAX_AGE_DAYS * 864e5;
const items = [...byId.values()]
  .filter((it) => new Date(it.date).getTime() >= limit && new Date(it.date).getTime() <= Date.now() + 864e5)
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, MAX_ITEMS);

await enrichAll(items);

const month = new Date().toISOString().slice(0, 7);
const usage = previous.translation?.month === month ? { ...previous.translation } : { month, chars: 0 };
await translate(items, usage);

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
