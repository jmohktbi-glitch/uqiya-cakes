// مؤقتات الخبز الذكية: تنبيهات مخصصة في أوقات محددة (لا تفتحي الفرن، الكيكة جاهزة...)
const KEY = 'uqiya.timers';
let list = []; let wake = null; let tickId = null; const listeners = new Set();
const load = () => { try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { list = []; } };
const save = () => { localStorage.setItem(KEY, JSON.stringify(list)); listeners.forEach((f) => f()); };
load();
export const onChange = (f) => (listeners.add(f), () => listeners.delete(f));
export const active = () => list;

// خطوات جاهزة لخبز كيكة: تنبيهات في نقاط محددة من الوقت
export function bakePlan(name, minutes) {
  const m = minutes, ev = [{ at: 0, msg: `بدأ الخبز. لا تفتحي الفرن أول ${Math.round(m * 0.7)} دقيقة` }];
  if (m >= 20) ev.push({ at: Math.round(m * 0.7), msg: 'الحين تقدرين تفتحين الفرن وتجربين الكيكة بالعود' });
  if (m >= 30) ev.push({ at: Math.round(m * 0.85), msg: 'قربت تجهز، شوفي لونها وغطيها بورق ألمنيوم لو احمرّت' });
  ev.push({ at: m, msg: `${name} جاهزة! طلّعيها وحطيها على الشبك`, final: true });
  return ev;
}
export const coolPlan = (name, minutes = 30) => [{ at: 0, msg: 'بدأ التبريد: اتركيها بالصينية 10 دقايق' }, { at: Math.min(10, minutes), msg: 'اقلبيها على الشبك' }, { at: minutes, msg: `${name} بردت، تقدرين تزيّنين`, final: true }];

export async function start(name, events) {
  const now = Date.now(); const t = { id: Math.random().toString(36).slice(2, 8), name, start: now, end: now + events.at(-1).at * 60000, events, fired: [] };
  list.push(t); save(); ensure();
  try { if (window.Notification && Notification.permission === 'default') await Notification.requestPermission(); } catch {}
  try { wake = await navigator.wakeLock?.request('screen'); } catch {}
  check(); return t;
}
export function stop(id) { list = list.filter((t) => t.id !== id); save(); if (!list.length) { wake?.release?.(); wake = null; clearInterval(tickId); tickId = null; } }
function ensure() { if (!tickId) tickId = setInterval(check, 1000); }

let beepCtx;
function beep() {
  try { beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)(); [0, 0.25, 0.5].forEach((d) => { const o = beepCtx.createOscillator(), g = beepCtx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(beepCtx.destination); g.gain.setValueAtTime(0.3, beepCtx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, beepCtx.currentTime + d + 0.2); o.start(beepCtx.currentTime + d); o.stop(beepCtx.currentTime + d + 0.22); }); } catch {}
}
function say(text) { try { const u = new SpeechSynthesisUtterance(text); u.lang = 'ar-SA'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} }
async function notify(title, body) {
  try { if (Notification.permission === 'granted') { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag: title + body, requireInteraction: true, vibrate: [200, 100, 200] }); else new Notification(title, { body }); } } catch {}
}
export const onAlert = { fn: null };
export function check() {
  const now = Date.now(); let dirty = false;
  for (const t of list) for (const [i, e] of t.events.entries()) {
    if (t.fired.includes(i) || now < t.start + e.at * 60000) continue;
    t.fired.push(i); dirty = true; beep(); say(e.msg); notify(t.name, e.msg); onAlert.fn?.(t, e);
  }
  const before = list.length; list = list.filter((t) => !(t.fired.length === t.events.length && now > t.end + 60000)); // يختفي بعد دقيقة من الانتهاء
  if (dirty || list.length !== before) save(); else listeners.forEach((f) => f());
  if (!list.length && tickId) { clearInterval(tickId); tickId = null; }
}
// ملف تقويم .ics: تنبيه موثوق من الآيفون حتى لو أُغلق التطبيق
export function icsFor(t) {
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = t.events.filter((e) => e.at > 0).map((e, i) => `BEGIN:VEVENT\nUID:${t.id}-${i}@uqiya\nDTSTAMP:${f(Date.now())}\nDTSTART:${f(t.start + e.at * 60000)}\nDTEND:${f(t.start + e.at * 60000 + 60000)}\nSUMMARY:${t.name}: ${e.msg}\nBEGIN:VALARM\nTRIGGER:PT0S\nACTION:DISPLAY\nDESCRIPTION:${e.msg}\nEND:VALARM\nEND:VEVENT`).join('\n');
  return `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//uqiya//ar\n${ev}\nEND:VCALENDAR`;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); if (list.length) { ensure(); navigator.wakeLock?.request('screen').then((w) => (wake = w), () => {}); } } });
if (list.length) { ensure(); check(); }
