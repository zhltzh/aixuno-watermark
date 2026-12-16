// Aixuno Watermark link parser — Cloudflare Worker
// API-compatible with api.aizak.cn: POST /api/parse, GET /api/download?url=
// Platforms: douyin, tiktok, kuaishou, xiaohongshu, twitter(X), pinterest, reddit
// Deploy: cd workers && npx wrangler deploy

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (url.pathname === '/health') return json({ ok: true }, 200);

    if (url.pathname === '/api/parse' && request.method === 'POST') {
      return handleParse(request).catch((err) =>
        json({ code: 1, detail: err.message || 'parse failed' }, 200)
      );
    }
    if (url.pathname === '/api/download') {
      return handleDownload(url, request).catch((err) =>
        new Response(err.message || 'proxy failed', { status: 502 })
      );
    }
    return new Response('not found', { status: 404, headers: CORS });
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

async function handleParse(request) {
  const selfBase = new URL(request.url).origin;
  const body = await request.json().catch(() => null);
  const raw = (body && body.url) || '';
  const target = extractUrl(raw);
  if (!target) return json({ code: 1, detail: 'empty url' });

  let result = null;
  let platform = null;

  if (/(douyin\.com|iesdouyin\.com)/i.test(target)) {
    platform = 'douyin';
    result = await parseDouyin(target);
  } else if (/(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i.test(target)) {
    platform = 'tiktok';
    result = await parseTiktok(target);
  } else if (/(kuaishou\.com|chenzhongtech\.com|kwai\.com)/i.test(target)) {
    platform = 'kuaishou';
    result = await parseKuaishou(target);
  } else if (/(xiaohongshu\.com|xhslink\.com)/i.test(target)) {
    platform = 'xiaohongshu';
    result = await parseXiaohongshu(target);
  } else if (/(twitter\.com|x\.com|t\.co)/i.test(target)) {
    platform = 'twitter';
    result = await parseTwitter(target);
  } else if (/(pinterest\.[a-z.]+|pin\.it)/i.test(target)) {
    platform = 'pinterest';
    result = await parsePinterest(target);
  } else if (/(reddit\.com|redd\.it)/i.test(target)) {
    platform = 'reddit';
    result = await parseReddit(target);
  } else if (/bilibili\.com|b23\.tv/i.test(target)) {
    return json({ code: 1, detail: 'bilibili: use cloud api' });
  } else {
    return json({ code: 1, detail: 'unsupported platform' });
  }

  return json({ code: 0, data: { platform, ...result, proxy: selfBase } });
}

function extractUrl(text) {
  const m = (text || '').match(/https?:\/\/[^\s]+/);
  return m ? m[0] : (text || '').trim();
}

async function fetchText(u, headers = {}) {
  const res = await fetch(u, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...headers },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`fetch ${res.status} for ${new URL(u).hostname}`);
  return await res.text();
}

function firstExisting(obj, paths) {
  for (const p of paths) {
    const v = p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
    if (v) return v;
  }
  return null;
}

// ---------- douyin ----------
async function parseDouyin(target) {
  let u = target;
  if (/v\.douyin\.com|iesdouyin\.com/i.test(u)) {
    const res = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'manual' });
    const loc = res.headers.get('location') || (res.status === 200 ? u : null);
    if (loc) u = loc;
  }
  const idm = u.match(/\/(?:video|note)\/(\d+)/) || u.match(/modal_id=(\d+)/) || u.match(/\/(\d{15,})/);
  if (!idm) throw new Error('douyin id not found');
  const id = idm[1];
  const html = await fetchText(`https://www.iesdouyin.com/share/video/${id}`);
  const jm = html.match(/window\._ROUTER_DATA\s*=\s*({[\s\S]*?})\s*<\/script>/);
  if (!jm) throw new Error('douyin data not found');
  const data = JSON.parse(jm[1]);
  const item =
    firstExisting(data, [
      'loaderData.video_(id)/page.videoInfoRes.item_list.0',
      'loaderData.note_(id)/page.videoInfoRes.item_list.0',
    ]) || null;
  if (!item) throw new Error('douyin item not found');
  let video = firstExisting(item, ['video.play_addr.url_list.0', 'video.play_addr.url_list.1']);
  if (video) video = video.replace('playwm', 'play');
  const images = (item.images || []).map((im) => firstExisting(im, ['url_list.2', 'url_list.1', 'url_list.0'])).filter(Boolean);
  return { title: item.desc || '', video_url: video || '', images };
}

// ---------- tiktok ----------
async function parseTiktok(target) {
  const html = await fetchText(target);
  const jm = html.match(/__UNIVERSAL_DATA_FOR_REHYDRATION__\s*=\s*({[\s\S]*?})\s*;?\s*<\/script>/);
  if (!jm) throw new Error('tiktok data not found');
  const data = JSON.parse(jm[1]);
  const item = firstExisting(data, [
    '__DEFAULT_SCOPE__.webapp.video-detail.itemInfoStruct.itemStruct',
    '__DEFAULT_SCOPE__.webapp.video-detail.itemInfoStruct.itemList.0',
  ]);
  if (!item) throw new Error('tiktok item not found');
  const video =
    firstExisting(item, ['video.downloadAddr', 'video.playAddr']) || '';
  const images = (item.imagePost?.images || [])
    .map((im) => im.imageURL?.urlList?.[0])
    .filter(Boolean);
  return { title: item.desc || '', video_url: video, images };
}

// ---------- kuaishou ----------
async function parseKuaishou(target) {
  const html = await fetchText(target);
  const vm = html.match(/"photoUrl":"(.*?)"/);
  const tm = html.match(/"caption":"(.*?)"[,}]/);
  if (!vm) throw new Error('kuaishou video not found');
  const video = JSON.parse(`"${vm[1]}"`);
  const title = tm ? JSON.parse(`"${tm[1]}"`) : '';
  return { title, video_url: video, images: [] };
}

// ---------- xiaohongshu ----------
async function parseXiaohongshu(target) {
  const html = await fetchText(target);
  const jm = html.match(/window\.__INITIAL_STATE__\s*=\s*({[\s\S]*?})\s*<\/script>/);
  if (!jm) throw new Error('xhs data not found');
  const data = JSON.parse(jm[1]);
  const map = data.note?.noteDetailMap || {};
  const first = Object.values(map)[0];
  const note = first?.data?.noteData || first?.data?.note || null;
  if (!note) throw new Error('xhs note not found');
  let video = '';
  try {
    const h264 = note.video?.media?.stream?.h264;
    video = (h264 && h264[0] && (h264[0].master_url || h264[0].backupUrls?.[0])) || '';
  } catch (e) { /* photo note */ }
  const images = (note.imageList || [])
    .map((im) => {
      const pr = (im.infoList || []).find((x) => x.imageScene === 'WB_PRV');
      return (pr && pr.imageUrl) || im.urlDefault || '';
    })
    .filter(Boolean);
  return { title: note.title || note.desc || '', video_url: video, images };
}

// ---------- twitter / X (via fxtwitter public API) ----------
async function parseTwitter(target) {
  let u = target;
  if (/t\.co/i.test(u)) {
    const res = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'manual' });
    const loc = res.headers.get('location');
    if (loc) u = loc;
  }
  const idm = u.match(/status(?:es)?\/(\d+)/);
  if (!idm) throw new Error('tweet id not found');
  const res = await fetch(`https://api.fxtwitter.com/status/${idm[1]}`, {
    headers: { 'User-Agent': UA },
  });
  if (!res.ok) throw new Error('x api failed');
  const j = await res.json();
  const tw = j.tweet || {};
  const video = tw.media?.videos?.[0]?.url || tw.media?.all?.find((m) => /\.mp4/.test(m)) || '';
  const images = (tw.media?.photos || []).map((p) => p.url).filter(Boolean);
  return { title: tw.text || '', video_url: video, images };
}

// ---------- pinterest ----------
async function parsePinterest(target) {
  let u = target;
  if (/pin\.it/i.test(u)) {
    const res = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'manual' });
    const loc = res.headers.get('location');
    if (loc) u = loc;
  }
  const html = await fetchText(u);
  const video =
    matchMeta(html, 'og:video:secure_url') ||
    matchMeta(html, 'og:video:url') ||
    matchMeta(html, 'og:video') ||
    '';
  const images = [matchMeta(html, 'og:image')].filter(Boolean);
  const title = matchMeta(html, 'og:title') || '';
  return { title, video_url: video, images };
}

function matchMeta(html, prop) {
  const m =
    html.match(new RegExp(`<meta[^>]*property="${prop}"[^>]*content="([^"]+)"`, 'i')) ||
    html.match(new RegExp(`<meta[^>]*content="([^"]+)"[^>]*property="${prop}"`, 'i'));
  return m ? m[1].replace(/&amp;/g, '&') : '';
}

// ---------- reddit ----------
async function parseReddit(target) {
  let u = target.replace(/\/+$/, '');
  if (/redd\.it/i.test(u)) {
    const res = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'manual' });
    const loc = res.headers.get('location');
    if (loc) u = loc;
  }
  const jm = u.match(/\/comments\/([a-z0-9]+)/);
  if (!jm) throw new Error('reddit post id not found');
  const apiUrl = `https://www.reddit.com/comments/${jm[1]}.json?raw_json=1`;
  const res = await fetch(apiUrl, { headers: { 'User-Agent': 'aixuno-worker/1.0' } });
  if (!res.ok) throw new Error('reddit api failed');
  const j = await res.json();
  const post = j[0]?.data?.children?.[0]?.data;
  if (!post) throw new Error('reddit post not found');
  const rv =
    post.secure_media?.reddit_video?.fallback_url ||
    post.media?.reddit_video?.fallback_url ||
    (post.crosspost_parent_list?.[0]?.secure_media?.reddit_video?.fallback_url) ||
    '';
  const gallery = post.gallery_data?.items
    ?.map((it) => it.media_id && `https://i.redd.it/${it.media_id}.${post.media_metadata?.[it.media_id]?.m?.split('/').pop() || 'jpg'}`)
    .filter(Boolean) || [];
  const preview = post.preview?.images?.[0]?.source?.url || '';
  const images = gallery.length ? gallery : preview ? [preview] : [];
  return { title: post.title || '', video_url: rv, images };
}

// ---------- media proxy ----------
function refererFor(host) {
  if (/bilibili|hdslb/.test(host)) return 'https://www.bilibili.com/';
  if (/xiaohongshu|xhscdn/.test(host)) return '';
  if (/tiktok|douyin|iesdouyin/.test(host)) return '';
  if (/kuaishou|chenzhongtech/.test(host)) return '';
  if (/pinimg/.test(host)) return '';
  return '';
}

async function handleDownload(url, request) {
  const target = url.searchParams.get('url');
  if (!target || !/^https?:\/\//i.test(target)) return new Response('bad url', { status: 400 });
  const targetUrl = new URL(target);
  const headers = { 'User-Agent': UA, Referer: refererFor(targetUrl.hostname) };
  const range = request.headers.get('range');
  if (range) headers['Range'] = range;
  const upstream = await fetch(target, { headers });
  const out = new Response(upstream.body, upstream);
  out.headers.set('Access-Control-Allow-Origin', '*');
  return out;
}
