import * as db from './db.js';
import { uid, get, save } from './db.js';
import * as E from './engine.js';
import * as api from './api.js';
import { $, h, toast, sheet, swipeRow, ico, buzz } from './ui.js';
import * as T from './timers.js';

const S = () => get();
const TABS = [['home', 'اليوم', ico.home], ['orders', 'الطلبات', ico.orders], ['cakes', 'الكيكات', ico.cake], ['pantry', 'المخزن', ico.pantry], ['money', 'الدفتر', ico.money]];
const STATUS = [['new', 'جديد', 'blue'], ['confirmed', 'مؤكد', 'blue'], ['deposit', 'عربون', 'warn'], ['paid', 'مدفوع', 'ok'], ['delivered', 'تم التسليم', 'ok']];
const UNIT = { g: 'جم', ml: 'مل', pc: 'حبة' };
let tab = 'home', online = false, filter = 'all';
const root = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v) => parseFloat(String(v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) || 0;
const shapeName = { round: 'دائرية', square: 'مربعة', rect: 'مستطيلة' };

function render() {
  root.innerHTML = `<main id="main"></main><nav class="tabs">${TABS.map(([k, n, i]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${i}${n}</button>`).join('')}</nav>`;
  root.querySelectorAll('nav button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; buzz(); render(); }));
  const m = $('#main'); ({ home: vHome, orders: vOrders, cakes: vCakes, pantry: vPantry, money: vMoney })[tab](m);
}
// كشيدة خفيفة للعناوين: ـ واحدة في أطول كلمة، بعد حرف يتصل بما بعده
const JOIN = 'بتثجحخسشصضطظعغفقكلمنهيئ';
function kashida(t) {
  const words = t.split(' '); let best = -1;
  words.forEach((w, i) => { if (w.replace(/^ال/, '').length >= 3 && (best < 0 || w.length > words[best].length)) best = i; });
  if (best < 0) return t;
  const w = words[best], pre = w.startsWith('ال') ? 2 : 0, mid = pre + Math.floor((w.length - pre) / 2);
  for (const k of [mid, mid - 1, mid + 1, mid - 2]) if (k > pre && k < w.length - 1 && JOIN.includes(w[k]) && /[\u0621-\u064A]/.test(w[k + 1])) { words[best] = w.slice(0, k + 1) + 'ـ' + w.slice(k + 1); break; }
  return words.join(' ');
}
const header = (t, s = '') => `<h1>${kashida(t)}</h1>${s ? `<p class="sub">${s}</p>` : ''}`;
const empty = (e, t, s) => `<div class="empty"><div class="e">${e}</div><b>${t}</b><p>${s}</p></div>`;

// ---------- حسابات مشتركة ----------
const cakeOf = (o) => S().recipes.find((r) => r.id === o.cakeId);
const orderCost = (o) => { const r = cakeOf(o); return r ? E.costCake(r, S().pantry, S().settings, { shape: o.shape, cm: o.cm, qty: o.qty || 1 }) : null; };
const upcoming = () => S().orders.filter((o) => o.status !== 'delivered').sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
function shortages() {
  const need = {};
  upcoming().forEach((o) => { const c = orderCost(o); c?.lines.forEach((l) => { need[l.pantryId] = (need[l.pantryId] || 0) + l.grams * (o.qty || 1); }); });
  return Object.entries(need).map(([id, q]) => { const p = S().pantry.find((x) => x.id === id); return p && q > p.stock ? { p, need: q, lack: q - p.stock } : null; }).filter(Boolean);
}

// ---------- اليوم ----------
function vHome(m) {
  const s = S(), bal = db.walletBalance(), up = upcoming().slice(0, 3), sh = shortages();
  m.innerHTML = header('أوقية الكعك', `<span class="chip ${online ? 'ok' : ''}">${online ? 'المساعد الذكي متصل' : 'المساعد الذكي غير متصل'}</span>`) +
    `<div class="card"><div class="hint">رصيد دفتر الكعك</div><div class="big num">${E.fmt(bal)} <small style="font-size:20px">ر.س</small></div></div>
    <div style="display:flex;gap:10px"><button class="btn block" id="nOrder">طلب جديد</button><button class="btn ghost block" id="nInv">صوّري فاتورة</button></div>
    ${(s.alerts || []).length ? `<h2>تنبيهات الربح</h2><div class="card">${s.alerts.map((x) => `<div class="row"><div class="grow">⚠️ ${esc(x.text)}</div></div>`).join('')}<button class="btn ghost block" id="clrA">تمام، فهمت</button></div>` : ''}
    <h2>المؤقتات</h2><div id="tm"></div><button class="btn ghost block" id="nTimer">${ico.timer} مؤقت خبز جديد</button>
    <h2>الطلبات القادمة</h2>${up.length ? up.map((o) => orderRow(o)).join('') : empty('🎂', 'ما في طلبات', 'اضغطي «طلب جديد» أو الصقي رسالة العميل')}
    ${sh.length ? `<h2>ناقص عندك</h2><div class="card">${sh.map((x) => `<div class="row"><div class="grow t">${esc(x.p.name)}</div><span class="chip bad num">${E.fmt(x.lack)} ${UNIT[x.p.unit]}</span></div>`).join('')}</div>` : ''}`;
  $('#nOrder').onclick = () => orderSheet(); $('#nInv').onclick = () => { tab = 'pantry'; render(); setTimeout(() => $('#invBtn')?.click(), 50); };
  $('#clrA')?.addEventListener('click', () => { S().alerts = []; save(); render(); }); bindOrderRows(m); $('#nTimer').onclick = () => timerSheet(); drawTimers(m);
}
function drawTimers(m) {
  const box = $('#tm', m); if (!box) return;
  const paint = () => { if (!box.isConnected) return; const now = Date.now(); box.innerHTML = T.active().map((t) => { const left = Math.max(0, t.end - now), mm = Math.floor(left / 60000), ss = Math.floor(left % 60000 / 1000); const nxt = t.events.find((e, i) => !t.fired.includes(i)); return `<div class="card"><div class="row" style="border:0;padding:0"><div class="grow"><div class="t">${esc(t.name)}</div><div class="s">${nxt ? esc(nxt.msg) : 'انتهى'}</div></div><div class="big num" style="font-size:34px">${mm}:${String(ss).padStart(2, '0')}</div><button class="chip bad" data-x="${t.id}" style="border:0">إيقاف</button></div></div>`; }).join(''); box.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => { T.stop(b.dataset.x); paint(); })); };
  paint(); const off = T.onChange(() => (box.isConnected ? paint() : off()));
}
T.onAlert.fn = (t, e) => { toast('⏰ ' + e.msg); buzz(200); };
function timerSheet(r) {
  const s = S(); const cakes = s.recipes;
  sheet(`<h2 style="margin-top:0">مؤقت خبز</h2><label>الكيكة</label><select id="ck"><option value="">— بدون —</option>${cakes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
    <div style="display:flex;gap:10px"><div style="flex:1"><label>مقاس سم</label><input id="cm" inputmode="decimal" value="20"></div><div style="flex:1"><label>مدة الخبز (دقيقة)</label><input id="mn" inputmode="numeric" value="35"></div></div>
    <p class="hint" id="ph">المدة تتعدّل حسب المقاس (+٤٪ لكل سم زيادة عن المقاس الأساسي). عدّليها لو تعرفين وقتك.</p>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cl" style="width:22px;min-height:22px"> أضيفي مؤقت تبريد بعده</label><br>
    <button class="btn block" id="go">ابدئي المؤقت</button><button class="btn ghost block" id="ics" style="margin-top:8px">أرسلي التنبيهات لتقويم الآيفون</button>`, (sh, close) => {
    const sync = () => { const c = cakes.find((x) => x.id === $('#ck', sh).value); if (!c) return; const cm = num($('#cm', sh).value) || c.baseCm; $('#mn', sh).value = Math.round((c.bakeMin || 35) * (1 + 0.04 * (cm - c.baseCm))); };
    $('#ck', sh).onchange = () => { const c = cakes.find((x) => x.id === $('#ck', sh).value); if (c) $('#cm', sh).value = c.baseCm; sync(); }; $('#cm', sh).oninput = sync;
    const plan = () => { const c = cakes.find((x) => x.id === $('#ck', sh).value), nm = c?.name || 'الكيكة', ev = T.bakePlan(nm, num($('#mn', sh).value) || 35); if ($('#cl', sh).checked) { const off = ev.at(-1).at; T.coolPlan(nm).forEach((e) => ev.push({ ...e, at: e.at + off, final: false })); ev.at(-1).final = true; } return { nm, ev }; };
    $('#go', sh).onclick = async () => { const { nm, ev } = plan(); await T.start(nm, ev); close(); render(); toast('بدأ المؤقت — لا تقفلين الشاشة'); };
    $('#ics', sh).onclick = () => { const { nm, ev } = plan(); const now = Date.now(); const t = { id: 'ics' + now.toString(36), name: nm, start: now, events: ev }; const a = h('<a download="uqiya-timer.ics"></a>'); a.href = URL.createObjectURL(new Blob([T.icsFor(t)], { type: 'text/calendar' })); a.click(); };
  });
}
function orderRow(o) {
  const st = STATUS.find((x) => x[0] === o.status) || STATUS[0], c = orderCost(o);
  return `<div class="swipe" data-o="${o.id}"><div class="act del">حذف</div><div class="front"><div class="row">
    <div class="grow"><div class="t">${esc(o.customer || 'عميل')} · ${esc(o.cakeName || '')}</div>
    <div class="s">${o.cm ? o.cm + ' سم · ' : ''}${esc(o.flavor || '')} ${o.due ? '· ' + esc(o.due) : ''}${c ? ` · ربح <span class="num">${Math.round(E.margin(o.price, c.total))}%</span>` : ''}</div></div>
    <div class="num t">${E.fmt(o.price)}</div><button class="chip ${st[2]}" data-adv="${o.id}" style="border:0">${st[1]}</button></div></div></div>`;
}
function bindOrderRows(m) {
  m.querySelectorAll('.swipe[data-o]').forEach((el) => {
    const o = S().orders.find((x) => x.id === el.dataset.o);
    swipeRow(el, () => { S().orders = S().orders.filter((x) => x.id !== o.id); save(); render(); toast('انحذف الطلب'); });
    $('.t', el).onclick = () => orderSheet(o);
  });
  m.querySelectorAll('[data-adv]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); advance(S().orders.find((x) => x.id === b.dataset.adv)); }));
}
function advance(o) {
  const i = STATUS.findIndex((x) => x[0] === o.status); if (i >= STATUS.length - 1) return;
  o.status = STATUS[i + 1][0]; o.paid = o.paid || 0;
  if (o.status === 'paid' || o.status === 'delivered') { const rest = Math.max(0, (o.price || 0) - o.paid); if (rest > 0 && o.status === 'paid') { S().ledger.push({ id: uid(), date: today(), type: 'in', amount: rest, note: `دفعة ${o.customer || ''}`, ref: o.id }); o.paid += rest; } }
  save(); toast('الحالة: ' + STATUS[i + 1][1]); render();
}
const today = () => new Date().toISOString().slice(0, 10);

// ---------- الطلبات ----------
function vOrders(m) {
  const list = S().orders.filter((o) => filter === 'all' || o.status === filter).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  m.innerHTML = header('الطلبات', 'اسحبي الطلب لليمين للحذف · اضغطي على الحالة للتقدّم') +
    `<div class="pill-row"><span class="chip ${filter === 'all' ? 'sel' : ''}" data-f="all">الكل</span>${STATUS.map((s) => `<span class="chip ${filter === s[0] ? 'sel' : ''}" data-f="${s[0]}">${s[1]}</span>`).join('')}</div>` +
    (list.length ? list.map(orderRow).join('') : empty('📋', 'ما في طلبات هنا', 'اضغطي + لطلب جديد')) +
    `<button class="fab" id="add">${ico.plus}</button>`;
  m.querySelectorAll('[data-f]').forEach((c) => (c.onclick = () => { filter = c.dataset.f; render(); }));
  $('#add').onclick = () => orderSheet(); bindOrderRows(m);
}
function orderSheet(o) {
  const isNew = !o; o = o || { id: uid(), status: 'new', shape: 'round', cm: 20, qty: 1, price: 0, deposit: 0, created: today() };
  const s = S(); const cakes = s.recipes;
  sheet(`<h2 style="margin-top:0">${isNew ? 'طلب جديد' : 'الطلب'}</h2>
    ${isNew ? `<label>الصقي رسالة العميل أو اكتبيها بالصوت <span class="hint">(اضغطي مايك الكيبورد)</span></label><textarea id="msg" rows="3" placeholder="مثلاً: ابغى كيكة شوكولاتة ٢٤ سم يوم الخميس"></textarea>
    <button class="btn ghost block" id="ai" style="margin-top:8px">${online ? 'افهمي الطلب بالذكاء' : 'افهمي الطلب (يحتاج المساعد)'}</button>` : ''}
    <label>اسم العميل</label><input id="cu" value="${esc(o.customer)}">
    <label>نوع الكيكة</label><select id="ck"><option value="">— اختاري —</option>${cakes.map((c) => `<option value="${c.id}" ${c.id === o.cakeId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div style="display:flex;gap:10px"><div style="flex:1"><label>الشكل</label><select id="sh">${Object.entries(shapeName).map(([k, v]) => `<option value="${k}" ${k === o.shape ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div style="flex:1"><label>المقاس (سم)</label><input id="cm" inputmode="decimal" value="${Array.isArray(o.cm) ? o.cm.join('x') : o.cm}"></div>
    <div style="flex:1"><label>العدد</label><input id="qt" inputmode="numeric" value="${o.qty}"></div></div>
    <label>النكهة / ملاحظات</label><input id="fl" value="${esc(o.flavor)}">
    <label>موعد التسليم</label><input id="du" type="date" value="${esc(o.due)}">
    <div style="display:flex;gap:10px"><div style="flex:1"><label>السعر</label><input id="pr" inputmode="decimal" value="${o.price || ''}"></div><div style="flex:1"><label>العربون</label><input id="dp" inputmode="decimal" value="${o.deposit || ''}"></div></div>
    <div class="card" id="calc"></div>
    <button class="btn block" id="sv">حفظ</button>`, (sh, close) => {
    const val = () => { const f = (i) => $(i, sh).value; const raw = f('#cm'); return { ...o, customer: f('#cu'), cakeId: f('#ck'), cakeName: cakes.find((c) => c.id === f('#ck'))?.name || o.cakeName || '', shape: f('#sh'), cm: raw.includes('x') ? raw.split('x').map(num) : num(raw), qty: num(f('#qt')) || 1, flavor: f('#fl'), due: f('#du'), price: num(f('#pr')), deposit: num(f('#dp')) }; };
    const upd = () => {
      const v = val(), c = v.cakeId ? orderCost(v) : null; if (!c) { $('#calc', sh).innerHTML = '<span class="hint">اختاري نوع الكيكة لتظهر التكلفة والربح</span>'; return; }
      const sug = E.suggestPrice(c.total, s.settings.targetMargin), vd = E.verdict(v.price, c.total, s.settings.targetMargin);
      $('#calc', sh).innerHTML = `<div class="row"><div class="grow">التكلفة</div><b class="num">${E.sar(c.total)}</b></div><div class="row"><div class="grow">السعر المقترح</div><b class="num">${E.sar(sug)}</b></div>` +
        (v.price ? `<div class="row"><div class="grow">الربح</div><b class="num">${E.sar(v.price - c.total)} (${Math.round(vd.m)}%)</b></div><span class="chip ${vd.tone}">${vd.text}</span>` : '') +
        (c.lines.some((l) => l.short > 0) ? `<p class="hint" style="color:var(--danger)">ناقص: ${c.lines.filter((l) => l.short > 0).map((l) => l.name).join('، ')}</p>` : '') + (c.hasMissing ? '<p class="hint">بعض المكونات بدون سعر — أضيفيها من فاتورة</p>' : '');
    };
    sh.addEventListener('input', upd); upd();
    $('#ai', sh)?.addEventListener('click', async () => {
      const t = $('#msg', sh).value.trim(); if (!t) return toast('اكتبي الرسالة أول');
      try { $('#ai', sh).innerHTML = '<span class="spin"></span>'; const { order } = await api.parseOrder(t, cakes.map((c) => c.name)); const it = order.items?.[0] || {};
        if (order.customer) $('#cu', sh).value = order.customer; if (it.size_cm) $('#cm', sh).value = it.size_cm; if (it.flavor) $('#fl', sh).value = [it.flavor, it.notes].filter(Boolean).join(' · ');
        if (/^\d{4}-/.test(order.due || '')) $('#du', sh).value = order.due; if (order.price_agreed) $('#pr', sh).value = order.price_agreed; if (it.qty) $('#qt', sh).value = it.qty;
        const hit = cakes.find((c) => E.normAr(it.cake).includes(E.normAr(c.name)) || E.normAr(c.name).includes(E.normAr(it.cake || '#'))); if (hit) $('#ck', sh).value = hit.id; upd();
        if (order.missing?.length) toast('اسألي العميل: ' + order.missing[0]); else toast('جاهز، راجعي وحفظ');
      } catch { toast('المساعد غير متصل — عبّي يدويًا'); } $('#ai', sh).textContent = 'افهمي الطلب بالذكاء'; });
    $('#sv', sh).onclick = () => {
      const v = val(); Object.assign(o, v);
      if (isNew) { S().orders.push(o); if (o.deposit > 0) { S().ledger.push({ id: uid(), date: today(), type: 'in', amount: o.deposit, note: `عربون ${o.customer || ''}`, ref: o.id }); o.paid = o.deposit; o.status = 'deposit'; } }
      save(); close(); render(); toast('انحفظ الطلب'); };
  });
}

// ---------- الكيكات ----------
function vCakes(m) {
  const s = S();
  m.innerHTML = header('الكيكات', 'كل كيكة بمقاس أساسي بالسنتيمتر وبالجرام — والتطبيق يكبّر ويصغّر') +
    (s.recipes.length ? s.recipes.map((r) => { const c = E.costCake(r, s.pantry, s.settings); return `<div class="card" data-r="${r.id}"><div class="row" style="border:0;padding:0"><div class="grow"><div class="t">${esc(r.name)}</div><div class="s">${shapeName[r.shape]} ${r.baseCm} سم · تكلفة <span class="num">${E.fmt(c.total)}</span>${c.hasMissing ? ' ⚠️' : ''}</div>${r.price ? (() => { const v = E.verdict(r.price, c.total, s.settings.targetMargin); return `<span class="chip ${v.tone}" style="margin-top:6px">ربح <span class="num">${Math.round(v.m)}%</span> · ${v.text}</span>`; })() : ''}</div><button class="chip blue" data-calc="${r.id}" style="border:0">احسبي</button></div></div>`; }).join('') : empty('🍰', 'ما أضفتي كيكات', 'أضيفي أول كيكة بمقاديرها بالجرام')) +
    `<button class="fab" id="add">${ico.plus}</button>`;
  $('#add').onclick = () => recipeSheet();
  m.querySelectorAll('[data-r]').forEach((c) => (c.onclick = () => recipeSheet(s.recipes.find((r) => r.id === c.dataset.r))));
  m.querySelectorAll('[data-calc]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); calcSheet(s.recipes.find((r) => r.id === b.dataset.calc)); }));
}
function calcSheet(r) {
  const s = S();
  sheet(`<h2 style="margin-top:0">${esc(r.name)}</h2><div style="display:flex;gap:10px"><div style="flex:1"><label>الشكل</label><select id="sh">${Object.entries(shapeName).map(([k, v]) => `<option value="${k}" ${k === r.shape ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div style="flex:1"><label>المقاس سم</label><input id="cm" inputmode="decimal" value="${r.baseCm}"></div><div style="flex:1"><label>الارتفاع</label><input id="ht" inputmode="decimal" value="${r.height}"></div></div>
    <label>سعر البيع (اختياري)</label><input id="pr" inputmode="decimal" value="${r.price || ''}"><div id="out"></div>`, (sh) => {
    const upd = () => {
      const raw = $('#cm', sh).value, cm = raw.includes('x') ? raw.split('x').map(num) : num(raw), shape = $('#sh', sh).value;
      const c = E.costCake(r, s.pantry, s.settings, { shape, cm, height: num($('#ht', sh).value) || r.height }), pr = num($('#pr', sh).value), vd = E.verdict(pr, c.total, s.settings.targetMargin);
      $('#out', sh).innerHTML = `<h2>المقادير</h2><div class="card">${c.lines.map((l) => `<div class="row"><div class="grow">${esc(l.name)}${l.short > 0 ? ' <span class="chip bad">ناقص</span>' : ''}</div><b class="num">${Math.round(l.grams / 5) * 5} ${UNIT[l.unit]}</b></div>`).join('')}</div>
      <h2>التكلفة</h2><div class="card"><div class="row"><div class="grow">مواد</div><span class="num">${E.fmt(c.ingredients)}</span></div><div class="row"><div class="grow">تغليف وإضافات</div><span class="num">${E.fmt(c.extras)}</span></div>${c.labor ? `<div class="row"><div class="grow">أجرتك</div><span class="num">${E.fmt(c.labor)}</span></div>` : ''}<div class="row"><div class="grow">غاز وكهرباء وهدر</div><span class="num">${E.fmt(c.overhead)}</span></div><div class="row"><b class="grow">المجموع</b><b class="num">${E.sar(c.total)}</b></div></div>
      <div class="card"><div class="row"><div class="grow">السعر المقترح (ربح ${s.settings.targetMargin}%)</div><b class="num">${E.sar(E.suggestPrice(c.total, s.settings.targetMargin))}</b></div>${pr ? `<span class="chip ${vd.tone}">${vd.text} · ${Math.round(vd.m)}%</span>` : ''}</div>`;
    };
    sh.addEventListener('input', upd); upd();
  });
}
function recipeSheet(r) {
  const isNew = !r, s = S(); r = r || { id: uid(), name: '', shape: 'round', baseCm: 20, height: 6, ingredients: [], extras: [], price: 0 };
  if (!s.pantry.length && isNew) return toast('أضيفي مواد في المخزن أول (أو صوّري فاتورة)');
  const draw = (sh) => {
    $('#ing', sh).innerHTML = r.ingredients.map((g, i) => `<div class="row"><select data-p="${i}" class="grow">${s.pantry.map((p) => `<option value="${p.id}" ${p.id === g.pantryId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><input data-g="${i}" inputmode="decimal" style="width:90px" value="${g.grams}" placeholder="جم"></div>`).join('') +
      r.extras.map((x, i) => `<div class="row"><input data-en="${i}" class="grow" value="${esc(x.name)}" placeholder="مثلاً علبة"><input data-ec="${i}" inputmode="decimal" style="width:90px" value="${x.cost}" placeholder="ر.س"></div>`).join('');
    sh.querySelectorAll('[data-p]').forEach((e) => (e.onchange = () => (r.ingredients[e.dataset.p].pantryId = e.value)));
    sh.querySelectorAll('[data-g]').forEach((e) => (e.oninput = () => (r.ingredients[e.dataset.g].grams = num(e.value))));
    sh.querySelectorAll('[data-en]').forEach((e) => (e.oninput = () => (r.extras[e.dataset.en].name = e.value)));
    sh.querySelectorAll('[data-ec]').forEach((e) => (e.oninput = () => (r.extras[e.dataset.ec].cost = num(e.value))));
  };
  sheet(`<h2 style="margin-top:0">${isNew ? 'كيكة جديدة' : 'تعديل'}</h2><label>الاسم</label><input id="nm" value="${esc(r.name)}" placeholder="كيكة شوكولاتة">
    <div style="display:flex;gap:10px"><div style="flex:1"><label>الشكل</label><select id="sh">${Object.entries(shapeName).map(([k, v]) => `<option value="${k}" ${k === r.shape ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div style="flex:1"><label>المقاس سم</label><input id="cm" inputmode="decimal" value="${r.baseCm}"></div><div style="flex:1"><label>الارتفاع سم</label><input id="ht" inputmode="decimal" value="${r.height}"></div></div>
    <h2>المقادير بهذا المقاس (جرام)</h2><div id="ing"></div><div style="display:flex;gap:8px"><button class="btn ghost" id="ai">+ مكوّن</button><button class="btn ghost" id="ae">+ علبة/تغليف</button></div>
    <div style="display:flex;gap:10px"><div style="flex:1"><label>سعرك الحالي</label><input id="pr" inputmode="decimal" value="${r.price || ''}"></div><div style="flex:1"><label>دقايق الخبز</label><input id="bk" inputmode="numeric" value="${r.bakeMin || 35}"></div></div><br><button class="btn block" id="sv">حفظ</button>${isNew ? '' : '<button class="btn danger block" id="dl" style="margin-top:10px">حذف الكيكة</button>'}`, (sh, close) => {
    draw(sh); $('#ai', sh).onclick = () => { r.ingredients.push({ pantryId: s.pantry[0].id, grams: 0 }); draw(sh); };
    $('#ae', sh).onclick = () => { r.extras.push({ name: '', cost: 0 }); draw(sh); };
    $('#sv', sh).onclick = () => { Object.assign(r, { name: $('#nm', sh).value || 'كيكة', shape: $('#sh', sh).value, baseCm: num($('#cm', sh).value) || 20, height: num($('#ht', sh).value) || 6, price: num($('#pr', sh).value), bakeMin: num($('#bk', sh).value) || 35 }); if (isNew) s.recipes.push(r); save(); close(); render(); };
    $('#dl', sh)?.addEventListener('click', () => { s.recipes = s.recipes.filter((x) => x !== r); save(); close(); render(); });
  });
}

// ---------- تنبيه نزول الهامش بعد تغيّر الأسعار ----------
const marginsSnapshot = () => Object.fromEntries(S().recipes.filter((r) => r.price).map((r) => [r.id, E.margin(r.price, E.costCake(r, S().pantry, S().settings).total)]));
function marginAlerts(before) {
  const s = S(), t = s.settings.targetMargin, now = marginsSnapshot();
  const hits = s.recipes.filter((r) => r.id in now && r.id in before && now[r.id] < before[r.id] - 1 && now[r.id] < t);
  s.alerts = hits.map((r) => ({ id: r.id, text: `«${r.name}»: الربح نزل من ${Math.round(before[r.id])}% إلى ${Math.round(now[r.id])}% بعد الأسعار الجديدة. السعر المقترح ${E.suggestPrice(E.costCake(r, s.pantry, s.settings).total, t)} ر.س` }));
  save(); if (hits.length) setTimeout(() => toast(`⚠️ ${hits.length} كيكة نزل ربحها — شوفي «اليوم»`), 2600);
}

// ---------- المخزن + الفواتير ----------
function vPantry(m) {
  const s = S(), sh = shortages();
  m.innerHTML = header('المخزن', 'مواد الكيك المستهلكة — تتحدث من الفواتير') +
    `<div style="display:flex;gap:10px"><button class="btn block" id="invBtn">${ico.cam.replace('<svg', '<svg width=22 height=22 stroke="#fff" fill="none" stroke-width="1.8"')} صوّري فاتورة</button><button class="btn ghost block" id="man">إضافة يدوي</button></div><input type="file" id="file" accept="image/*" hidden>
    ${sh.length ? `<h2>قائمة الشراء</h2><div class="card">${sh.map((x) => `<div class="row"><div class="grow t">${esc(x.p.name)}</div><span class="num">${E.fmt(x.lack)} ${UNIT[x.p.unit]}</span></div>`).join('')}</div>` : ''}
    <h2>المواد (${s.pantry.length})</h2>${s.pantry.length ? s.pantry.map((p) => `<div class="swipe" data-p="${p.id}"><div class="act del">حذف</div><div class="front"><div class="row"><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${esc(p.cat || '')} · <span class="num">${(p.costPer * (p.unit === 'pc' ? 1 : 1000)).toFixed(2)}</span> ر.س/${p.unit === 'pc' ? 'حبة' : p.unit === 'g' ? 'كجم' : 'لتر'}</div></div><b class="num">${E.fmt(p.stock)} ${UNIT[p.unit]}</b></div></div></div>`).join('') : empty('🧺', 'المخزن فاضي', 'صوّري أول فاتورة وبيتعبى لوحده')}
    ${s.equipment.length ? `<h2>أدوات ثابتة</h2><div class="card">${s.equipment.map((e) => `<div class="row"><div class="grow">${esc(e.name)}</div><span class="num">${E.fmt(e.price)}</span></div>`).join('')}</div>` : ''}`;
  $('#man').onclick = () => pantrySheet();
  m.querySelectorAll('[data-p]').forEach((el) => { const p = s.pantry.find((x) => x.id === el.dataset.p); swipeRow(el, () => { s.pantry = s.pantry.filter((x) => x !== p); save(); render(); }); $('.t', el).onclick = () => pantrySheet(p); });
  $('#invBtn').onclick = () => $('#file').click();
  $('#file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const ld = sheet('<div class="empty"><span class="spin"></span><p>أقرأ الفاتورة… قد تأخذ دقيقة</p></div>');
    try { const { invoice } = await api.readInvoice(await api.imageToB64(f)); ld.close(); setTimeout(() => invoiceSheet(invoice), 350); }
    catch { ld.close(); toast('المساعد غير متصل — أضيفي المواد يدويًا'); }
  };
}
function pantrySheet(p) {
  const isNew = !p; p = p || { id: uid(), name: '', unit: 'g', stock: 0, costPer: 0, cat: '' };
  sheet(`<h2 style="margin-top:0">${isNew ? 'مادة جديدة' : esc(p.name)}</h2><label>الاسم</label><input id="nm" value="${esc(p.name)}"><label>الوحدة</label><select id="un">${Object.entries(UNIT).map(([k, v]) => `<option value="${k}" ${k === p.unit ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <label>الكمية الموجودة</label><input id="st" inputmode="decimal" value="${p.stock}"><label>سعر الكيلو / اللتر / الحبة (ر.س)</label><input id="cp" inputmode="decimal" value="${p.costPer ? p.costPer * (p.unit === 'pc' ? 1 : 1000) : ''}"><br><button class="btn block" id="sv">حفظ</button>`, (sh, close) => {
    $('#sv', sh).onclick = () => { const u = $('#un', sh).value; Object.assign(p, { name: $('#nm', sh).value, unit: u, stock: num($('#st', sh).value), costPer: num($('#cp', sh).value) / (u === 'pc' ? 1 : 1000) }); if (isNew) S().pantry.push(p); save(); close(); render(); };
  });
}
function invoiceSheet(inv) {
  const items = (inv.items || []).map((it) => ({ ...it, n: E.normalizeLine(it), keep: true, kind: it.kind === 'equipment' ? 'equipment' : 'consumable' }));
  const sum = items.reduce((a, i) => a + i.n.total, 0), ok = !inv.total || Math.abs(sum - inv.total) < Math.max(1, inv.total * 0.03) || Math.abs(sum * 1.15 - inv.total) < Math.max(1, inv.total * 0.03);
  sheet(`<h2 style="margin-top:0">راجعي الفاتورة</h2><p class="sub">${esc(inv.store || '')} ${esc(inv.date || '')}</p>
    ${ok ? '' : `<p class="chip warn">مجموع الأصناف (${E.fmt(sum)}) ما يطابق الإجمالي (${E.fmt(inv.total)}) — راجعي الأرقام</p>`}
    <div id="its"></div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="wal" style="width:22px;min-height:22px" checked> اخصمي المواد المستهلكة من دفتر الكعك</label><br><button class="btn block" id="ok">اعتماد</button>`, (sh, close) => {
    const draw = () => ($('#its', sh).innerHTML = items.map((it, i) => `<div class="row"><input type="checkbox" data-k="${i}" ${it.keep ? 'checked' : ''} style="width:22px;min-height:22px"><div class="grow"><div class="t">${esc(it.name)}</div><div class="s"><u data-q="${i}" class="num">${E.fmt(it.n.baseQty)} ${UNIT[it.n.unit]}</u> · <span class="num">${E.fmt(it.n.total)} ر.س</span> <span class="hint">(اضغطي الكمية للتعديل)</span></div></div><button class="chip ${it.kind === 'equipment' ? 'warn' : 'ok'}" data-s="${i}" style="border:0">${it.kind === 'equipment' ? 'أداة ثابتة' : 'مستهلك'}</button></div>`).join(''));
    draw(); sh.addEventListener('click', (e) => { const t = e.target; if (t.dataset.s) { const it = items[t.dataset.s]; it.kind = it.kind === 'equipment' ? 'consumable' : 'equipment'; buzz(); draw(); } if (t.dataset.k) items[t.dataset.k].keep = t.checked;
      if (t.dataset.q) { const it = items[t.dataset.q], v = num(prompt('الكمية الإجمالية بال' + (it.n.unit === 'pc' ? 'حبة' : 'جرام/مل') + ':', it.n.baseQty)); if (v) { it.n.baseQty = v; it.n.costPer = it.n.total / v; draw(); } } });
    $('#ok', sh).onclick = () => {
      const s = S(); let spent = 0; const before = marginsSnapshot();
      items.filter((i) => i.keep).forEach((it) => {
        if (it.kind === 'equipment') { s.equipment.push({ id: uid(), name: it.name, price: it.n.total, date: inv.date || today(), store: inv.store }); return; }
        const key = E.normAr(it.name); let p = s.pantry.find((x) => E.normAr(x.name) === key || E.normAr(x.name).includes(key) || key.includes(E.normAr(x.name)));
        if (!p) { p = { id: uid(), name: it.name, cat: it.category, unit: it.n.unit, stock: 0, costPer: it.n.costPer }; s.pantry.push(p); }
        if (p.unit === it.n.unit) { const t = p.stock + it.n.baseQty; p.costPer = t ? (p.stock * p.costPer + it.n.total) / t : it.n.costPer; p.stock = t; } // متوسط مرجّح
        spent += it.n.total;
      });
      if (spent && $('#wal', sh).checked) s.ledger.push({ id: uid(), date: inv.date || today(), type: 'out', amount: E.r2(spent), note: 'مشتريات ' + (inv.store || ''), ref: 'inv' });
      s.invoices.push({ id: uid(), date: inv.date || today(), store: inv.store, total: inv.total, posted: true }); save(); close(); render(); toast('تحدّث المخزن'); marginAlerts(before); };
  });
}

// ---------- المحفظة ----------
function vMoney(m) {
  const s = S(), bal = db.walletBalance(), inc = s.ledger.filter((l) => l.type === 'in').reduce((a, l) => a + l.amount, 0), out = s.ledger.filter((l) => l.type === 'out').reduce((a, l) => a + l.amount, 0);
  const done = s.orders.filter((o) => o.status === 'paid' || o.status === 'delivered'), rev = done.reduce((a, o) => a + (o.price || 0), 0), cost = done.reduce((a, o) => a + (orderCost(o)?.total || 0) * (o.qty || 1), 0);
  const low = done.filter((o) => { const c = orderCost(o); return c && E.margin(o.price, c.total) < s.settings.targetMargin - 10; });
  m.innerHTML = header('دفتر الكعك', 'حساب الكعك المنفصل — دفتر للمتابعة فقط، ما يحفظ فلوس') + `<div class="card"><div class="hint">الرصيد</div><div class="big num">${E.fmt(bal)}</div><div class="row"><div class="grow">دخل</div><b class="num" style="color:var(--success)">${E.fmt(inc)}</b></div><div class="row"><div class="grow">مشتريات مواد</div><b class="num">${E.fmt(out)}</b></div></div>
    <div style="display:flex;gap:10px"><button class="btn block" id="in">+ دخل</button><button class="btn ghost block" id="out">− مصروف</button></div>
    ${capRadar()}
    <h2>الربح</h2><div class="card"><div class="row"><div class="grow">مبيعات مدفوعة</div><b class="num">${E.fmt(rev)}</b></div><div class="row"><div class="grow">تكلفة تقديرية</div><b class="num">${E.fmt(cost)}</b></div><div class="row"><b class="grow">الربح</b><b class="num">${E.fmt(rev - cost)} ${rev ? `(${Math.round(E.margin(rev, cost))}%)` : ''}</b></div>
    ${low.length ? `<span class="chip warn">${low.length} طلب ربحه أقل من هدفك</span>` : ''}</div><button class="btn ghost block" id="tips">نصائح لرفع الربح</button><div id="tipo"></div>
    <h2>الحركات</h2>${s.ledger.length ? [...s.ledger].reverse().slice(0, 30).map((l) => `<div class="swipe" data-l="${l.id}"><div class="act del">حذف</div><div class="front"><div class="row"><div class="grow"><div class="t">${esc(l.note)}</div><div class="s">${esc(l.date)}</div></div><b class="num" style="color:${l.type === 'in' ? 'var(--success)' : 'var(--ink)'}">${l.type === 'in' ? '+' : '−'}${E.fmt(l.amount)}</b></div></div></div>`).join('') : empty('💰', 'ما في حركات', '')}
    <h2>الإعدادات</h2><div class="card"><button class="btn ghost block" id="set">الإعدادات والمساعد</button><br><br><button class="btn ghost block" id="exp">نسخة احتياطية كاملة (JSON)</button><br><br><button class="btn ghost block" id="csv">تصدير Excel (CSV)</button></div>`;
  m.querySelectorAll('[data-l]').forEach((el) => swipeRow(el, () => { s.ledger = s.ledger.filter((x) => x.id !== el.dataset.l); save(); render(); }));
  const mv = (type) => sheet(`<h2 style="margin-top:0">${type === 'in' ? 'دخل جديد' : 'مصروف'}</h2><label>المبلغ</label><input id="a" inputmode="decimal"><label>الوصف</label><input id="n"><br><button class="btn block" id="sv">حفظ</button>`, (sh, close) => ($('#sv', sh).onclick = () => { const a = num($('#a', sh).value); if (!a) return; s.ledger.push({ id: uid(), date: today(), type, amount: a, note: $('#n', sh).value || (type === 'in' ? 'دخل' : 'مصروف') }); save(); close(); render(); }));
  $('#in').onclick = () => mv('in'); $('#out').onclick = () => mv('out');
  $('#tips').onclick = async () => {
    const tips = []; const lowR = s.recipes.map((r) => ({ r, c: E.costCake(r, s.pantry, s.settings) })).filter((x) => x.r.price && E.margin(x.r.price, x.c.total) < s.settings.targetMargin);
    lowR.forEach((x) => tips.push(`«${x.r.name}»: سعرك ${x.r.price} والمقترح ${E.suggestPrice(x.c.total, s.settings.targetMargin)} ر.س`));
    tips.push('أضيفي رسوم تصميم للكيكات المزخرفة ورسوم استعجال للطلبات أقل من ٤٨ ساعة', 'اطلبي عربون لا يقل عن ٣٠٪ في الطلبات الخاصة');
    if (online) try { tips.push(...(await api.advice({ rev, cost, margin: rev ? E.margin(rev, cost) : 0 })).tips); } catch {}
    $('#tipo').innerHTML = `<div class="card">${[...new Set(tips)].map((t) => `<div class="row">💡 <div class="grow">${esc(t)}</div></div>`).join('')}</div>`; };
  $('#exp').onclick = () => { const a = h(`<a download="uqiya-backup-${today()}.json"></a>`); a.href = URL.createObjectURL(new Blob([db.exportJSON()])); a.click(); };
  $('#set').onclick = settingsSheet; $('#csv').onclick = exportCSV;
}
function capRadar() {
  const s = S(), d = new Date(), ym = d.toISOString().slice(0, 7), y = ym.slice(0, 4);
  const sum = (f) => s.ledger.filter((l) => l.type === 'in' && f(l.date || '')).reduce((a, l) => a + l.amount, 0);
  const mo = sum((x) => x.startsWith(ym)), yr = sum((x) => x.startsWith(y));
  const bar = (v, cap, label) => { const p = Math.min(100, v / cap * 100), tone = p >= 90 ? 'var(--danger)' : p >= 70 ? 'var(--warn)' : 'var(--primary)'; return `<div class="row" style="display:block"><div style="display:flex"><div class="grow">${label}</div><span class="num">${E.fmt(v)} / ${E.fmt(cap)}</span></div><div class="bar" style="margin-top:6px"><i style="width:${p}%;background:${tone}"></i></div></div>`; };
  const warn = mo >= 27000 || yr >= 168750 ? '<p class="hint" style="color:var(--danger)">قربتي من الحد — راجعي متطلبات السجل التجاري أو التسجيل الضريبي (برنامج تجسير / زاتكا)</p>' : '';
  return `<h2>رادار الحدود النظامية</h2><div class="card">${bar(mo, 30000, 'دخل هذا الشهر (سقف الأسر المنتجة)')}${bar(yr, 187500, 'دخل هذي السنة (حد التسجيل الضريبي الاختياري)')}${warn}<p class="hint">تقديري من دخل الدفتر فقط. الأرقام من بنك التنمية وزاتكا — تأكدي منها عند الجهة.</p></div>`;
}
function exportCSV() {
  const s = S(), q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`, tbl = (title, head, rows) => [title, head.map(q).join(','), ...rows.map((r) => r.map(q).join(','))].join('\n');
  const out = [
    tbl('الطلبات', ['العميل', 'الكيكة', 'المقاس', 'العدد', 'الموعد', 'السعر', 'العربون', 'الحالة', 'التكلفة', 'الربح %'], s.orders.map((o) => { const c = orderCost(o); return [o.customer, o.cakeName, o.cm, o.qty, o.due, o.price, o.deposit, (STATUS.find((x) => x[0] === o.status) || [])[1], c ? c.total : '', c ? Math.round(E.margin(o.price, c.total)) : '']; })),
    tbl('الكيكات', ['الاسم', 'الشكل', 'المقاس', 'التكلفة', 'السعر', 'الربح %', 'المقترح'], s.recipes.map((r) => { const c = E.costCake(r, s.pantry, s.settings); return [r.name, shapeName[r.shape], r.baseCm, c.total, r.price, r.price ? Math.round(E.margin(r.price, c.total)) : '', E.suggestPrice(c.total, s.settings.targetMargin)]; })),
    tbl('المخزن', ['المادة', 'الكمية', 'الوحدة', 'سعر الوحدة'], s.pantry.map((p) => [p.name, p.stock, UNIT[p.unit], p.costPer])),
    tbl('الدفتر', ['التاريخ', 'النوع', 'المبلغ', 'الوصف'], s.ledger.map((l) => [l.date, l.type === 'in' ? 'دخل' : 'مصروف', l.amount, l.note])),
  ].join('\n\n');
  const a = h(`<a download="uqiya-${today()}.csv"></a>`); a.href = URL.createObjectURL(new Blob(['\ufeff' + out], { type: 'text/csv' })); a.click();
}
function settingsSheet() {
  const st = S().settings;
  sheet(`<h2 style="margin-top:0">الإعدادات</h2><label>رابط المساعد (من اللابتوب)</label><input id="u" value="${esc(st.apiUrl)}" placeholder="https://xxxx.trycloudflare.com" dir="ltr"><label>الرمز (اختياري)</label><input id="t" value="${esc(st.token)}" dir="ltr">
    <label>هدف الربح ٪</label><input id="tm" inputmode="numeric" value="${st.targetMargin}"><label>غاز وكهرباء وهدر ٪</label><input id="oh" inputmode="numeric" value="${st.overheadPct}"><label>أجرتك لكل كيكة (ر.س)</label><input id="lb" inputmode="decimal" value="${st.labor}"><label>رصيد أول المدة</label><input id="w0" inputmode="decimal" value="${st.wallet0}">
    <br><button class="btn block" id="sv">حفظ</button><br><button class="btn ghost block" id="demo">تعبئة بيانات تجريبية</button>`, (sh, close) => {
    $('#sv', sh).onclick = async () => { Object.assign(st, { apiUrl: $('#u', sh).value.trim(), token: $('#t', sh).value.trim(), targetMargin: num($('#tm', sh).value), overheadPct: num($('#oh', sh).value), labor: num($('#lb', sh).value), wallet0: num($('#w0', sh).value) }); save(); online = await api.health(); close(); render(); };
    $('#demo', sh).onclick = () => { demo(); close(); render(); toast('تمت التعبئة'); };
  });
}
function demo() {
  const s = S(), P = (name, unit, stock, kg) => { const p = { id: uid(), name, unit, stock, costPer: kg / (unit === 'pc' ? 1 : 1000) }; s.pantry.push(p); return p.id; };
  const f = P('طحين', 'g', 5000, 4), su = P('سكر', 'g', 4000, 4.5), bu = P('زبدة', 'g', 1000, 38), eg = P('بيض', 'pc', 30, 0.8), co = P('شوكولاتة', 'g', 1500, 45), cr = P('كريمة', 'ml', 2000, 22);
  s.recipes.push({ id: uid(), name: 'كيكة شوكولاتة', shape: 'round', baseCm: 20, height: 6, price: 120, ingredients: [{ pantryId: f, grams: 250 }, { pantryId: su, grams: 250 }, { pantryId: bu, grams: 200 }, { pantryId: eg, grams: 4 }, { pantryId: co, grams: 200 }, { pantryId: cr, grams: 250 }], extras: [{ name: 'علبة وقاعدة', cost: 8 }] });
  s.settings.wallet0 = 200; save();
}

// ---------- تشغيل ----------
db.load(); navigator.storage?.persist?.();
// ربط المساعد برابط واحد: ‎#pair=<رابط الخادم>|<الرمز>
{ const hs = decodeURIComponent(location.hash); const m = hs.match(/pair=(https?:\/\/[^|&\s]+)(?:[|&]t(?:oken)?=?|\|)?([A-Za-z0-9]*)/); if (m) { const st = get().settings; st.apiUrl = m[1].replace(/\/+$/, ''); st.token = m[2] || ''; save(); history.replaceState(null, '', location.pathname); setTimeout(() => toast('تم ربط المساعد الذكي ✓'), 500); } }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
render();
const ping = async () => { const o = online; online = await api.health(); if (o !== online && tab === 'home') render(); };
ping(); document.addEventListener('visibilitychange', () => !document.hidden && ping());
