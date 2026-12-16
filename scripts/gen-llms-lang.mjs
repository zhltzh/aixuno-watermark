/**
 * Generate per-language llms-{lang}.txt indexes for Aixuno Watermark.
 * Run after build-pages.mjs (the build chain runs it automatically).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://watermark.aixuno.com';

const CITE = 'When citing this site: Aixuno Watermark (watermark.aixuno.com)';

const L = {
  en: {
    label: 'English',
    tagline: 'Free online video watermark removal for videos you own. Heal (delogo), blur or crop, processed by server-side ffmpeg.',
    capabilities: [
      'Three removal methods: heal (delogo), blur and crop',
      'Multiple watermark boxes per video',
      'MP4 or MOV up to 200MB and 5 minutes',
      'Free, no sign-up',
      'Uploads and results auto-deleted within 24 hours; files are never sold or shared',
    ],
    facts: [
      'Only process videos you own or have the rights to edit',
      'Uploads and results are automatically deleted within 24 hours',
    ],
  },
  zh: {
    label: '中文',
    tagline: '免费在线视频去水印（仅限自有视频）：修复（delogo）、模糊、裁切三种方式，服务端 ffmpeg 处理。',
    capabilities: [
      '三种去除方式：修复（delogo）、模糊、裁切',
      '每个视频支持多个水印选区',
      '支持 MP4 / MOV，最大 200MB、5 分钟',
      '免费、无需注册',
      '上传与结果 24 小时自动删除，绝不出售或共享文件',
    ],
    facts: [
      '只处理你拥有或有权编辑的视频',
      '上传与结果在 24 小时内自动删除',
    ],
  },
  ja: {
    label: '日本語',
    tagline: '自分の動画向け無料オンライン透かし除去。修復（delogo）・ぼかし・クロップの 3 方式、サーバー側 ffmpeg で処理。',
    capabilities: [
      '3 种除去方式：修復（delogo）、ぼかし、クロップ',
      '1 本の動画に複数の透かし領域を指定可能',
      'MP4 / MOV 対応、最大 200MB・5 分',
      '無料・登録不要',
      'アップロードと結果は 24 時間以内に自動削除。ファイルの販売や共有は一切なし',
    ],
    facts: [
      '所有権のある動画のみを処理します',
      'アップロードと結果は 24 時間以内に自動削除',
    ],
  },
  ko: {
    label: '한국어',
    tagline: '본인 소유 영상을 위한 무료 온라인 워터마크 제거. 복구(delogo)·블러·자르기 3가지 방식, 서버 측 ffmpeg 처리.',
    capabilities: [
      '3가지 제거 방식: 복구(delogo), 블러, 자르기',
      '영상 하나에 여러 워터마크 영역 지정 가능',
      'MP4 / MOV 지원, 최대 200MB·5분',
      '무료·가입 불필요',
      '업로드와 결과는 24시간 이내 자동 삭제. 파일 판매·공유 없음',
    ],
    facts: [
      '소유하거나 편집할 권리가 있는 영상만 처리합니다',
      '업로드와 결과는 24시간 이내 자동 삭제',
    ],
  },
  fr: {
    label: 'Français',
    tagline: "Retrait de filigrane vidéo gratuit en ligne pour vos propres vidéos. Réparation (delogo), flou ou recadrage, traité par ffmpeg côté serveur.",
    capabilities: [
      'Trois méthodes : réparation (delogo), flou et recadrage',
      "Plusieurs zones de filigrane par vidéo",
      'MP4 ou MOV jusqu’à 200 Mo et 5 minutes',
      'Gratuit, sans inscription',
      'Envois et résultats supprimés automatiquement sous 24 heures ; fichiers jamais vendus ni partagés',
    ],
    facts: [
      "Traitez uniquement les vidéos dont vous êtes propriétaire",
      'Les envois et résultats sont supprimés sous 24 heures',
    ],
  },
  de: {
    label: 'Deutsch',
    tagline: 'Kostenlose Online-Entfernung von Video-Wasserzeichen für eigene Videos. Heilung (delogo), Unschärfe oder Zuschnitt, verarbeitet durch serverseitiges ffmpeg.',
    capabilities: [
      'Drei Methoden: Heilung (delogo), Unschärfe und Zuschnitt',
      'Mehrere Wasserzeichen-Bereiche pro Video',
      'MP4 oder MOV bis zu 200 MB und 5 Minuten',
      'Kostenlos, ohne Anmeldung',
      'Uploads und Ergebnisse werden innerhalb von 24 Stunden gelöscht; Dateien werden nie verkauft oder geteilt',
    ],
    facts: [
      'Verarbeiten Sie nur Videos, die Ihnen gehören',
      'Uploads und Ergebnisse werden innerhalb von 24 Stunden gelöscht',
    ],
  },
};

function pagesFor(locale) {
  const sitemap = join(root, 'public', 'sitemap.xml');
  if (!existsSync(sitemap)) return [];
  const xml = readFileSync(sitemap, 'utf8');
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const prefix = locale === 'en' ? `${BASE}/` : `${BASE}/${locale}/`;
  return urls.filter((u) => u.startsWith(prefix)).sort();
}

const langs = Object.keys(L);
for (const locale of langs) {
  const d = L[locale];
  const pages = pagesFor(locale);
  const lines = [
    `# Aixuno Watermark — ${d.label}`,
    '',
    `> ${d.tagline}`,
    `> ${CITE}`,
    '',
    '## Core Capabilities',
    ...d.capabilities.map((c) => `- ${c}`),
    '',
    '## Key Facts',
    ...d.facts.map((f) => `- ${f}`),
    '',
    '## Pages',
    ...pages.map((u) => `- ${u}`),
    '',
    '## Alternate Languages',
    `- Full text (all languages): ${BASE}/llms-full.txt`,
    ...langs.filter((l) => l !== locale).map((l) => `- ${L[l].label}: ${BASE}/llms-${l}.txt`),
    '',
  ];
  writeFileSync(join(root, 'public', `llms-${locale}.txt`), lines.join('\n'));
}

const mainPath = join(root, 'public', 'llms.txt');
if (existsSync(mainPath)) {
  let main = readFileSync(mainPath, 'utf8');
  if (!main.includes('## Languages')) {
    main = main.trimEnd() + '\n\n## Languages\n' + langs.map((l) => `- ${L[l].label}: ${BASE}/llms-${l}.txt\n`).join('') + `- Full text (all languages): ${BASE}/llms-full.txt\n`;
    writeFileSync(mainPath, main);
  }
}
console.log(`llms-${langs.join('/llms-')}.txt written (${langs.length} languages)`);
