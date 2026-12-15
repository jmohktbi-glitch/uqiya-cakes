// أدوات واجهة: تنبيه، شيت سفلي، اهتزاز، سحب للحذف
export const $ = (s, el = document) => el.querySelector(s);
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
export const buzz = (ms = 12) => navigator.vibrate?.(ms);
export function toast(msg) { const t = h(`<div class="toast">${msg}</div>`); document.body.append(t); buzz(); setTimeout(() => t.remove(), 2400); }
export function sheet(html, onMount) {
  const bg = h('<div class="sheet-bg"></div>'); const sh = h(`<div class="sheet"><div class="grab"></div>${html}</div>`);
  document.body.append(bg, sh); requestAnimationFrame(() => { bg.classList.add('on'); sh.classList.add('on'); });
  const close = () => { bg.classList.remove('on'); sh.classList.remove('on'); setTimeout(() => { bg.remove(); sh.remove(); }, 300); };
  bg.onclick = close;
  // سحب الشيت للأسفل لإغلاقه
  let y0 = null, dy = 0; const grab = $('.grab', sh);
  grab.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; sh.style.transition = 'none'; }, { passive: true });
  grab.addEventListener('touchmove', (e) => { dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
  grab.addEventListener('touchend', () => { sh.style.transition = ''; sh.style.transform = ''; if (dy > 90) close(); dy = 0; });
  onMount?.(sh, close); return { el: sh, close };
}
// سحب الصف جهة اليمين (RTL: السحب نحو اليسار) لإظهار زر الحذف
export function swipeRow(el, onDelete) {
  const front = $('.front', el); let x0 = 0, dx = 0, drag = false;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; drag = true; front.style.transition = 'none'; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (!drag) return; dx = e.touches[0].clientX - x0; if (dx > 0) front.style.transform = `translateX(${Math.min(dx, 140)}px)`; else front.style.transform = ''; }, { passive: true });
  el.addEventListener('touchend', () => { drag = false; front.style.transition = ''; if (dx > 90) { buzz(20); front.style.transform = 'translateX(110%)'; setTimeout(onDelete, 180); } else front.style.transform = ''; dx = 0; });
}
export const ico = {
  home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/></svg>',
  orders: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  cake: '<svg viewBox="0 0 24 24"><path d="M4 20h16v-6a2 2 0 00-2-2H6a2 2 0 00-2 2zM4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1 4 0M12 12V8M12 4c-1 1-1 2 0 2s1-1 0-2z"/></svg>',
  pantry: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6zM8 8V6a4 4 0 018 0v2"/></svg>',
  money: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  timer: '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};
