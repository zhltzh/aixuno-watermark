const API = import.meta.env.PROD ? 'https://api.aizak.cn/api' : '/api';

function timeout(ms) {
  return AbortSignal.timeout(ms);
}

export async function apiAvailable() {
  try {
    const res = await fetch(`${API}/health`, { signal: timeout(1500) });
    return res.ok;
  } catch (err) {
    return false;
  }
}

export async function uploadFile(file, kind) {
  const form = new FormData();
  // kind 必须先于 file 追加：服务端流式解析 multipart 时，file part 之后
  // 才到达的字段读不到（file.fields.kind 为空，kind 回退成 image，
  // 导致合法视频被按图片魔数校验而 400）
  form.append('kind', kind);
  form.append('file', file, file.name || (kind === 'video' ? 'video.mp4' : 'photo.jpg'));
  const res = await fetch(`${API}/uploads?kind=${encodeURIComponent(kind)}`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`upload failed: ${res.status}`);
  const data = await res.json();
  return data.fileKey;
}

export async function createJob(payload) {
  const res = await fetch(`${API}/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`create job failed: ${res.status}`);
  return res.json();
}

export async function getJob(id) {
  const res = await fetch(`${API}/jobs/${encodeURIComponent(id)}`, { signal: timeout(8000) });
  if (!res.ok) throw new Error(`job status failed: ${res.status}`);
  return res.json();
}

export function jobFileUrl(id) {
  return `${API}/jobs/${encodeURIComponent(id)}/file`;
}

export async function pollJob(id, onUpdate, intervalMs = 1500, timeoutMs = 15 * 60 * 1000) {
  const start = Date.now();
  for (;;) {
    const job = await getJob(id);
    onUpdate(job);
    if (job.status === 'done' || job.status === 'failed') return job;
    // 服务端任务卡住时兜底：超时返回合成 failed，避免前端无限转圈
    if (Date.now() - start > timeoutMs) {
      return { ...job, status: 'failed', error: 'poll timeout' };
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
