import { get } from './db.js';
// الاتصال بخادم اللابتوب. إذا ما كان شغّال، التطبيق يكمل بدونه.
async function call(path, body, ms = 240000) {
  const s = get().settings; if (!s.apiUrl) throw new Error('offline');
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(s.apiUrl.replace(/\/$/, '') + path, { method: body ? 'POST' : 'GET', signal: c.signal,
      headers: { 'content-type': 'application/json', 'x-uqiya-token': s.token || '' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j;
  } finally { clearTimeout(t); }
}
export const health = () => call('/health', null, 4000).then((j) => j.ok && j.ollama, () => false);
export const readInvoice = (b64) => call('/ai/invoice', { image: b64 });
export const parseOrder = (text, cakes) => call('/ai/order', { text, cakes });
export const advice = (summary) => call('/ai/advice', { summary });
// تصغير الصورة قبل الإرسال (أسرع وأدق على الموديلات الصغيرة)
export function imageToB64(file, max = 1600) {
  return new Promise((ok, no) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
    }; img.onerror = no; img.src = URL.createObjectURL(file);
  });
}
