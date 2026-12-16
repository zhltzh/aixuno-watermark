import { FFmpeg } from '@ffmpeg/ffmpeg';

let ffmpeg = null;
let loading = null;

function assetURL(rel) {
  return new URL(rel, document.baseURI).href;
}

async function getFFmpeg() {
  if (ffmpeg) return ffmpeg;
  if (loading) return loading;
  loading = (async () => {
    const instance = new FFmpeg();
    instance.on('log', ({ message }) => {
      if (window.__ffmpegDebug) console.log('[ffmpeg]', message);
    });
    await instance.load({
      classWorkerURL: assetURL('ffmpeg/worker.js'),
      coreURL: assetURL('ffmpeg/ffmpeg-core.js'),
      wasmURL: assetURL('ffmpeg/ffmpeg-core.wasm'),
    });
    ffmpeg = instance;
    return instance;
  })();
  return loading;
}

/** Clamp watermark regions so filters stay inside the frame. */
export function clampRegions(regions, vw, vh) {
  return regions
    .map((r) => {
      const x = Math.max(1, Math.round(r.x));
      const y = Math.max(1, Math.round(r.y));
      const w = Math.min(Math.round(r.w), vw - 1 - x);
      const h = Math.min(Math.round(r.h), vh - 1 - y);
      return { x, y, w, h };
    })
    .filter((r) => r.w >= 4 && r.h >= 4);
}

function sigmaFor(r) {
  return Math.max(6, Math.min(28, Math.floor(Math.min(r.w, r.h) / 3)));
}

/**
 * Build ffmpeg args for local in-browser processing.
 * method: 'blur' (split/crop/gblur/overlay chain) or 'delogo' (chained delogo).
 */
export function buildLocalArgs(method, regions, vw, vh, inName, outName) {
  const boxes = clampRegions(regions, vw, vh);
  if (!boxes.length) throw new Error('no valid regions');

  const enc = [
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '23',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-movflags', '+faststart',
    '-y',
  ];

  if (method === 'delogo') {
    const vf = boxes.map((r) => `delogo=x=${r.x}:y=${r.y}:w=${r.w}:h=${r.h}`).join(',');
    return ['-i', inName, '-vf', vf, ...enc, outName];
  }

  // blur: one split per region, crop -> gblur -> overlay back in order
  const n = boxes.length;
  let f = `[0:v]split=${n + 1}[base]`;
  for (let i = 0; i < n; i++) f += `[s${i}]`;
  for (let i = 0; i < n; i++) {
    const r = boxes[i];
    f += `;[s${i}]crop=${r.w}:${r.h}:${r.x}:${r.y},gblur=sigma=${sigmaFor(r)}[b${i}]`;
  }
  let cur = 'base';
  for (let i = 0; i < n; i++) {
    const r = boxes[i];
    const outTag = i === n - 1 ? '[vout]' : `[t${i}]`;
    f += `;[${cur}][b${i}]overlay=${r.x}:${r.y}${outTag}`;
    cur = `t${i}`;
  }
  return ['-i', inName, '-filter_complex', f, '-map', '[vout]', '-map', '0:a?', ...enc, outName];
}

/**
 * Run ffmpeg in the browser.
 * files: [{ name, data }] — data is ArrayBuffer or Uint8Array.
 * Returns Uint8Array of the output file.
 */
export async function runLocalFFmpeg(files, args, { onProgress } = {}) {
  const ff = await getFFmpeg();
  if (onProgress) {
    ff.on('progress', ({ progress }) => {
      if (progress > 0) onProgress(Math.min(1, progress));
    });
  }
  for (const { name, data } of files) {
    await ff.writeFile(name, new Uint8Array(data));
  }
  try {
    await ff.exec(args);
  } catch (err) {
    throw new Error(`ffmpeg: ${err.message || err}`);
  }
  const outName = args[args.length - 1];
  const data = await ff.readFile(outName);
  for (const { name } of files) {
    try { await ff.deleteFile(name); } catch (err) { /* ignore */ }
  }
  try { await ff.deleteFile(outName); } catch (err) { /* ignore */ }
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

export function isFFmpegReady() {
  return !!ffmpeg;
}
