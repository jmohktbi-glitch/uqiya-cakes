// محرك الحسابات: كل الحسابات هنا، بدون ذكاء اصطناعي، تشتغل بدون إنترنت.
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const fmt = (n) => new Intl.NumberFormat('ar-SA-u-nu-latn', { maximumFractionDigits: 2 }).format(n || 0);
export const sar = (n) => fmt(n) + ' ر.س';

// مساحة الكيكة بالسنتيمتر المربع: round = قطر، square = ضلع، rect = "عرض×طول"
export function area(shape, cm) {
  if (shape === 'round') return Math.PI * (cm / 2) ** 2;
  if (shape === 'square') return cm * cm;
  if (Array.isArray(cm)) return cm[0] * cm[1];
  return cm * cm;
}
// تكبير/تصغير الوصفة: حسب المساحة × الارتفاع، مع هامش فقد صغير
export function scaleFactor(recipe, shape, cm, height) {
  const base = area(recipe.shape, recipe.baseCm);
  const f = area(shape, cm) / base * ((height || recipe.height) / recipe.height);
  return f;
}
export const normAr = (s) => (s || '').toString().toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

// تكلفة كيكة بالسنتيمتر المحدد
export function costCake(recipe, pantry, settings, { shape = recipe.shape, cm = recipe.baseCm, height = recipe.height, qty = 1 } = {}) {
  const f = scaleFactor(recipe, shape, cm, height);
  const lines = recipe.ingredients.map((ing) => {
    const p = pantry.find((x) => x.id === ing.pantryId);
    const grams = ing.grams * f;
    const cost = p ? grams * (p.costPer || 0) : 0;
    return { name: p?.name || '؟', grams, cost, missing: !p || !p.costPer, stock: p?.stock ?? 0, short: p ? Math.max(0, grams * qty - p.stock) : grams * qty, unit: p?.unit || 'g', pantryId: ing.pantryId };
  });
  const ingredients = lines.reduce((a, l) => a + l.cost, 0);
  const extras = (recipe.extras || []).reduce((a, e) => a + (+e.cost || 0), 0); // علبة، قاعدة، شمعة
  const labor = settings.labor || 0;               // أجرة وقتها لكل كيكة (اختياري)
  const sub = ingredients + extras + labor;
  const overhead = sub * (settings.overheadPct || 0) / 100; // غاز وكهرباء وتوصيل...
  const total = sub + overhead;
  return { lines, ingredients: r2(ingredients), extras: r2(extras), labor: r2(labor), overhead: r2(overhead), total: r2(total), factor: f, hasMissing: lines.some((l) => l.missing) };
}
// هامش الربح من سعر البيع: (السعر - التكلفة) / السعر
export const margin = (price, cost) => (price > 0 ? (price - cost) / price * 100 : 0);
export const suggestPrice = (cost, targetMargin) => Math.ceil(cost / (1 - Math.min(targetMargin, 80) / 100) / 5) * 5; // تقريب لأقرب 5 ريال

export function verdict(price, cost, target = 40) {
  const m = margin(price, cost);
  if (!price) return { tone: 'blue', text: 'ما حددتي سعر بعد', m };
  if (m < 15) return { tone: 'bad', text: 'الربح ضعيف جدًا — تقريبًا تشتغلين مجانًا', m };
  if (m < target - 10) return { tone: 'warn', text: 'الربح أقل من هدفك — فكري ترفعين السعر', m };
  if (m <= target + 25) return { tone: 'ok', text: 'ربح معقول', m };
  return { tone: 'ok', text: 'ربح ممتاز — تأكدي أن السعر مناسب للسوق', m };
}
// تحويل سطر فاتورة إلى وحدة أساسية (جم / مل / حبة) وسعر الوحدة
export function normalizeLine(it) {
  const n = (v) => (typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.]/g, '')) || 0);
  const toBase = { كجم: ['g', 1000], كيلو: ['g', 1000], جم: ['g', 1], جرام: ['g', 1], لتر: ['ml', 1000], مل: ['ml', 1], حبة: ['pc', 1], حبه: ['pc', 1], علبة: ['pc', 1], علبه: ['pc', 1], كرتون: ['pc', 1], كيس: ['pc', 1] };
  const qty = n(it.qty) || 1; const total = n(it.line_total) || n(it.unit_price) * qty;
  let unit = 'pc', base = qty;
  const u = toBase[(it.unit || '').trim()];
  const pu = toBase[(it.pack_unit || '').trim()] || (u && u[0] !== 'pc' ? u : null); // الموديل أحيانًا يترك وحدة العبوة فارغة
  if (n(it.pack_size) && pu && pu[0] !== 'pc') { unit = pu[0]; base = qty * n(it.pack_size) * pu[1]; }
  else if (u && u[0] !== 'pc') { unit = u[0]; base = qty * u[1]; }
  return { unit, baseQty: base, costPer: base ? total / base : 0, total };
}
