/**
 * Generate public/llms-full.txt for Aixuno Watermark from the built pages
 * plus the UI i18n dictionary.
 *
 * FAQ answers are injected at runtime by JS from src/i18n.js (the static
 * HTML carries empty placeholders), so this script imports the dictionary
 * and appends per-language FAQ blocks to the home and tool pages.
 *
 * Run after `npm run build` (CI does this automatically).
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(root, 'dist');
const BASE = 'https://watermark.aixuno.com';
const TODAY = new Date().toISOString().slice(0, 10);
const LOCALES = { en: '', zh: 'zh/', ja: 'ja/', ko: 'ko/', fr: 'fr/', de: 'de/' };
const FAQ_KEYS = ['faq1', 'faq2', 'faq3', 'faq4', 'faq5', 'faq6', 'faq7'];

// src/i18n.js mixes the pure STRINGS dictionary with DOM-dependent code and
// does not export STRINGS, so slice the dictionary block and evaluate it.
function loadStrings() {
  const src = readFileSync(join(root, 'src', 'i18n.js'), 'utf8');
  const start = src.indexOf('const STRINGS = {');
  const end = src.indexOf('export const LANGUAGES');
  if (start < 0 || end < 0 || end <= start) throw new Error('STRINGS block not found in src/i18n.js');
  const slice = src.slice(start, end).trim().replace(/;\s*$/, '');
  return new Function(`${slice}; return STRINGS;`)();
}
const STRINGS = loadStrings();

function faqFor(locale) {
  const dict = STRINGS[locale] ?? STRINGS[locale === 'en' ? 'en' : locale];
  if (!dict) return [];
  const faqs = [];
  for (const k of FAQ_KEYS) {
    const q = dict[`${k}_q`];
    const a = dict[`${k}_a`];
    if (q && a) faqs.push({ q, a });
  }
  return faqs;
}

function listPages(localeDir, prefix) {
  const pages = [];
  const base = statSync(localeDir, { throwIfNoEntry: false });
  if (!base) return pages;
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name), rel ? `${rel}/${entry.name}` : entry.name);
      else if (entry.name.endsWith('.html') && entry.name !== '404.html') {
        pages.push({ file: join(dir, entry.name), rel: rel ? `${rel}/${entry.name}` : entry.name });
      }
    }
  };
  walk(localeDir, '');
  return pages
    .map((p) => {
      const path = p.rel.replace(/index\.html$/, '');
      return { ...p, url: `${BASE}/${prefix}${path}` };
    })
    .sort((a, b) => a.rel.localeCompare(b.rel, 'en', { numeric: true }));
}

function decode(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

const title = (h) => (h.match(/<title[^>]*>([\s\S]*?)<\/title>/) ? decode(h.match(/<title[^>]*>([\s\S]*?)<\/title>/)[1]).trim() : '');
const desc = (h) => (h.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/??>/) ? decode(h.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/??>/)[1]).trim() : '');

function bodyText(html) {
  let c = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '');
  const h1 = c.search(/<h1[\s>]/i);
  const footer = c.toLowerCase().lastIndexOf('<footer');
  let slice = c;
  if (h1 >= 0 && (footer < 0 || footer > h1)) slice = c.slice(h1, footer > 0 ? footer : undefined);
  else if (footer > 0) slice = c.slice(0, footer);
  let text = slice
    .replace(/<\/(p|h1|h2|h3|h4|h5|h6|li|tr|div|section|article|blockquote|summary|dd|dt)>/gi, '\n')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  text = decode(text);
  return text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

const sections = [];
const toc = [];
let count = 0;

for (const [locale, prefix] of Object.entries(LOCALES)) {
  const faqs = faqFor(locale);
  for (const page of listPages(join(DIST, locale === 'en' ? '' : locale), prefix)) {
    const html = readFileSync(page.file, 'utf8');
    const t = title(html);
    toc.push(`- [${t || page.url}](${page.url})`);
    const body = bodyText(html);
    const lines = [`## ${t || page.url}`, '', `URL: ${page.url}`];
    const d = desc(html);
    if (d) lines.push(`Summary: ${d}`);
    lines.push('');
    if (body) lines.push(body, '');
    const isFaqPage = /(?:^|\/)(?:index|remove)\.html$/.test(page.rel);
    if (isFaqPage && faqs.length) {
      lines.push('FAQ:');
      for (const f of faqs) lines.push(`Q: ${f.q}`, `A: ${f.a}`, '');
    }
    sections.push(lines.join('\n').trim() + '\n');
    count++;
  }
}

const header = [
  '# Aixuno Watermark — complete content reference',
  '',
  '> Free online video watermark remover: mark the watermark area, choose heal, blur or crop, and server-side ffmpeg cleans your video. For videos you own — no sign-up, uploads and results auto-deleted within 24 hours.',
  '> Full text of every public page on https://watermark.aixuno.com, generated for language models.',
  '> The condensed index is at https://watermark.aixuno.com/llms.txt.',
  `> Generated ${TODAY}. ${count} pages (English, Chinese zh/, Japanese ja/, Korean ko/, French fr/ and German de/ editions).`,
  '',
  '## Contents',
  '',
  ...toc,
  '',
  '---',
  '',
].join('\n');

const out = header + sections.join('\n---\n\n');
writeFileSync(join(root, 'public', 'llms-full.txt'), out);
writeFileSync(join(DIST, 'llms-full.txt'), out);
console.log(`llms-full.txt written (${count} pages, ${out.length} bytes)`);
