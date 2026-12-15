// خادم أوقية الكعك — يشتغل على اللابتوب، يكلّم Ollama المحلي. بدون أي مكتبات خارجية.
import http from 'node:http';

const PORT = process.env.PORT || 8787;
const OLLAMA = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const VISION_MODEL = process.env.VISION_MODEL || 'qwen3-vl:8b-instruct';
const TEXT_MODEL = process.env.TEXT_MODEL || 'qwen3-vl:8b-instruct';
const TOKEN = process.env.UQIYA_TOKEN || ''; // اختياري: رمز بسيط يمنع الغرباء لو الرابط تسرّب

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-uqiya-token',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};
const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', ...cors });
  res.end(JSON.stringify(obj));
};
const readBody = (req) => new Promise((ok, no) => {
  let b = ''; req.on('data', (c) => { b += c; if (b.length > 25e6) { no(new Error('big')); req.destroy(); } });
  req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { no(e); } });
});

async function chat(model, messages, { json = true, timeout = 240000 } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(OLLAMA + '/api/chat', {
      method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false, ...(json ? { format: 'json' } : {}), options: { temperature: 0.1 } }),
    });
    if (!r.ok) throw new Error('ollama ' + r.status);
    const j = await r.json();
    return j.message?.content || '';
  } finally { clearTimeout(t); }
}
const parseJSON = (s) => { try { return JSON.parse(s); } catch { const m = s.match(/\{[\s\S]*\}/); if (m) try { return JSON.parse(m[0]); } catch {} return null; } };

const INVOICE_PROMPT = `أنت محاسب لخبّازة كعك منزلية. اقرأ الفاتورة المرفقة (عربي أو إنجليزي) وأخرج JSON فقط بهذا الشكل بالضبط:
{"store":"اسم المتجر","date":"YYYY-MM-DD أو null","total":رقم,"vat":رقم,"items":[{"name":"اسم الصنف بالعربي","qty":رقم,"unit":"كجم|جم|لتر|مل|حبة|علبة|كرتون","pack_size":رقم أو null,"pack_unit":"جم|مل|حبة|null","unit_price":رقم,"line_total":رقم,"kind":"consumable|equipment","category":"طحين وسكر|ألبان وبيض|نكهات وشوكولاتة|تغليف|أدوات|أخرى"}]}
القواعد: consumable = مواد خام وتغليف تُستهلك (طحين، سكر، زبدة، علب، شموع). equipment = أدوات تُستخدم سنوات (قوالب، خلاط، مضارب، ماكينة). الأرقام أرقام لا نصوص. لا تخترع أصنافًا غير موجودة. إن لم تقرأ شيئًا اكتب null.`;

const ORDER_PROMPT = (text, cakes) => `اليوم ${new Date().toISOString().slice(0,10)} (${new Date().toLocaleDateString("ar-SA",{weekday:"long"})}). أنت مساعدة لخبّازة كعك سعودية. وصلها طلب من عميل (نص رسالة واتساب أو تفريغ فويس نوت). استخرج JSON فقط:
{"customer":"اسم العميل أو null","items":[{"cake":"اسم الكيكة","shape":"round|square|rect","size_cm":رقم,"flavor":"النكهة أو null","qty":رقم,"notes":"طلبات خاصة أو null"}],"due":"YYYY-MM-DD أو نص الموعد أو null","price_agreed":رقم أو null,"deposit":رقم أو null,"missing":["معلومات ناقصة تحتاج تسأل العميل عنها"]}
الكيكات المعروفة عندها: ${cakes.join('، ') || 'لا يوجد'}. الأرقام بالسنتيمتر للقطر. لا تخمّن ما لم يُذكر.
الرسالة:
"""${text}"""`;

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url, 'http://x');
  if (TOKEN && url.pathname !== '/health' && req.headers['x-uqiya-token'] !== TOKEN) return send(res, 401, { error: 'unauthorized' });
  try {
    if (url.pathname === '/health') {
      let models = [];
      try { models = (await (await fetch(OLLAMA + '/api/tags')).json()).models.map((m) => m.name); } catch {}
      return send(res, 200, { ok: true, ollama: models.length > 0, vision: models.includes(VISION_MODEL), text: models.includes(TEXT_MODEL) });
    }
    if (url.pathname === '/ai/invoice' && req.method === 'POST') {
      const { image } = await readBody(req); // base64 بدون البادئة
      if (!image) return send(res, 400, { error: 'no image' });
      let out = null, raw = '';
      for (let i = 0; i < 2 && !out?.items; i++) { // محاولتان
        raw = await chat(VISION_MODEL, [{ role: 'user', content: INVOICE_PROMPT, images: [image] }]);
        out = parseJSON(raw);
      }
      if (!out?.items) return send(res, 422, { error: 'لم أستطع قراءة الفاتورة', raw });
      return send(res, 200, { invoice: out, model: VISION_MODEL });
    }
    if (url.pathname === '/ai/order' && req.method === 'POST') {
      const { text, cakes = [] } = await readBody(req);
      if (!text) return send(res, 400, { error: 'no text' });
      const out = parseJSON(await chat(TEXT_MODEL, [{ role: 'user', content: ORDER_PROMPT(text, cakes) + '' }]));
      if (!out) return send(res, 422, { error: 'لم أفهم الطلب' });
      return send(res, 200, { order: out, model: TEXT_MODEL });
    }
    if (url.pathname === '/ai/advice' && req.method === 'POST') {
      const { summary } = await readBody(req);
      const out = await chat(TEXT_MODEL, [{ role: 'user', content: `أنت مستشارة مالية ودودة لخبّازة كعك منزلية. اكتبي 3 نصائح قصيرة جدًا بالعربي البسيط (جملة لكل نصيحة) لتحسين الربح بناءً على هذه الأرقام. أخرجي JSON: {"tips":["..."]}\n${JSON.stringify(summary)}` }]);
      return send(res, 200, parseJSON(out) || { tips: [] });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, () => console.log(`أوقية الكعك — الخادم يشتغل على http://localhost:${PORT}`));
