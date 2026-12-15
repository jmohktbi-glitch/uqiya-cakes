// تخزين محلي بسيط على الجوال (localStorage). كل البيانات تبقى عند المستخدمة.
const KEY = 'uqiya.v1';
const empty = () => ({
  settings: { apiUrl: '', token: '', labor: 0, overheadPct: 5, vat: false, targetMargin: 40, wallet0: 0 },
  pantry: [],      // {id,name,cat,unit('g'|'ml'|'pc'),stock,costPer(ريال لكل وحدة),updated}
  equipment: [],   // {id,name,price,date,store}
  recipes: [],     // {id,name,shape,baseCm,height,bakeMin,ingredients:[{pantryId,grams}],extras:[{name,cost}],price}
  orders: [],      // {id,customer,phone,cakeId,cakeName,shape,cm,flavor,qty,due,price,deposit,status,notes,created}
  ledger: [],      // {id,date,type:'in'|'out',amount,note,ref}
  invoices: [],    // {id,date,store,total,items,posted}
});
let state; const subs = new Set();
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export function load() {
  try { state = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; state.settings = { ...empty().settings, ...state.settings }; }
  catch { state = empty(); }
  return state;
}
export const get = () => state || load();
export function save() { localStorage.setItem(KEY, JSON.stringify(state)); subs.forEach((f) => f()); }
export const on = (f) => (subs.add(f), () => subs.delete(f));
export const exportJSON = () => JSON.stringify(get(), null, 1);
export function importJSON(t) { state = { ...empty(), ...JSON.parse(t) }; save(); }
export function walletBalance() {
  const s = get(); return s.settings.wallet0 + s.ledger.reduce((a, l) => a + (l.type === 'in' ? l.amount : -l.amount), 0);
}
