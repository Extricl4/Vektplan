// "Min vei": the route to getting bigger. Pure maths from what he tells the app; nothing here is a rule.
// - Energy: Mifflin–St Jeor resting energy × an activity factor (an estimate; people differ by ±10–15 %).
// - Gain pace: 0.25–0.5 % of body weight per week for beginners (Iraki et al. 2019), ≈ 1000 kcal/day per kg/week.
// - Protein: 1.6 g/kg/day (Morton et al. 2018); after training 0.25–0.4 g/kg, 20–40 g (ISSN 2017; more after
//   whole-body sessions, Macnaughton et al. 2016).
// - Muscle: beginners who train and eat enough often gain roughly 0.5–1 % of body weight a month as muscle.
import { S, mutate, latestWeight } from './store.js';
import { dayKey, addDays, parseKey } from './util.js';
import { tr } from './i18n.js';
import { dayTotals } from './nutrition.js';

const N = (en, nb) => ({ en, nb });
export const ACT = {
  low: { f: 1.2, name: N('Mostly sitting', 'Sitter mest'), sub: N('little walking, no training', 'lite gåing, ingen trening') },
  light: { f: 1.375, name: N('A bit active', 'Litt aktiv'), sub: N('training 1–3 days a week', 'trener 1–3 dager i uka') },
  active: { f: 1.55, name: N('Active', 'Aktiv'), sub: N('training 3–5 days a week', 'trener 3–5 dager i uka') },
  very: { f: 1.725, name: N('Very active', 'Veldig aktiv'), sub: N('hard training most days', 'trener hardt de fleste dager') },
};
export const ACT_ORDER = ['low', 'light', 'active', 'very'];
export const PACE = {
  calm: { pct: 0.0025, name: N('Calm', 'Rolig'), sub: N('Easiest on the stomach', 'Snillest mot magen') },
  steady: { pct: 0.004, name: N('Steady', 'Jevn'), sub: N('A good middle way', 'En god mellomting') },
  faster: { pct: 0.005, name: N('Faster', 'Raskere'), sub: N('The top of what is advised for beginners', 'Det øverste som anbefales for nybegynnere') },
};
export const PACE_ORDER = ['calm', 'steady', 'faster'];

const r50 = (x) => Math.round(x / 50) * 50;
const r5 = (x) => Math.round(x / 5) * 5;

export const grow = () => ({ sex: 'm', age: 20, act: 'light', pace: 'steady', start: null, startKcal: null, step: 200, every: 14, extra: 0, ...(S().grow || {}) });
export const setGrow = (fn) => mutate((s) => { s.grow = { ...grow(), ...(s.grow || {}) }; fn(s.grow); });

export function body() {
  const g = grow();
  const w = latestWeight();
  return { kg: w?.kg || null, cm: S().profile.heightCm || null, age: g.age, sex: g.sex };
}

// Resting energy (Mifflin–St Jeor).
export function bmr({ kg, cm, age, sex }) {
  if (!kg || !cm || !age) return null;
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5);
}

// Average of what he actually ate on the last 7 days he logged at least twice (not today).
export function eatingNow(key = dayKey()) {
  const vals = [];
  for (let i = 1; i <= 14 && vals.length < 7; i++) {
    const k = addDays(key, -i);
    const t = dayTotals(k);
    if (t.n >= 2 && t.kcal > 300) vals.push(t.kcal);
  }
  return vals.length >= 3 ? r50(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
}

// Everything the screen needs, from the current inputs.
export function plan() {
  const g = grow();
  const b = body();
  const rest = bmr(b);
  if (!rest) return { ready: false, body: b, g };
  const maintain = r50(rest * ACT[g.act].f);
  const weekly = PACE[g.pace].pct * b.kg; // kg per week
  const surplus = r50(weekly * 1000);
  const target = maintain + surplus + (g.extra || 0);
  const protein = r5(1.6 * b.kg);
  const now = eatingNow();
  const healthyMin = Math.round(18.5 * (b.cm / 100) ** 2 * 10) / 10;
  const bmi = Math.round((b.kg / (b.cm / 100) ** 2) * 10) / 10;
  return { ready: true, g, body: b, rest: Math.round(rest), maintain, weekly, surplus, target, protein, now, healthyMin, bmi };
}

// The route: from what he eats now up to the target, a small step every couple of weeks.
export function steps(p = plan()) {
  if (!p.ready) return [];
  const g = p.g;
  const from = g.start ? g.startKcal : (p.now != null ? Math.min(p.now, p.target) : Math.max(p.target - 600, p.maintain - 300));
  const list = [];
  let k = r50(from);
  let i = 0;
  while (k < p.target && i < 12) {
    list.push({ i, kcal: k, fromDay: i * g.every });
    k = Math.min(p.target, k + g.step);
    i++;
  }
  list.push({ i, kcal: p.target, fromDay: i * g.every, last: true });
  return list;
}

export const routeOn = () => !!grow().start;

// Where he is on the route today.
export function routeNow(key = dayKey()) {
  const g = grow();
  if (!g.start) return null;
  const p = plan();
  if (!p.ready) return null;
  const list = steps(p);
  const days = Math.max(0, Math.round((parseKey(key) - parseKey(g.start)) / 86400000));
  let cur = list[0];
  for (const s of list) if (days >= s.fromDay) cur = s;
  const next = list.find((s) => s.fromDay > days) || null;
  return { p, list, cur, next, days, nextIn: next ? next.fromDay - days : 0 };
}

export function startRoute() {
  const p = plan();
  if (!p.ready) return;
  const first = steps(p)[0];
  setGrow((g) => { g.start = dayKey(); g.startKcal = first.kcal; });
  mutate((s) => { s.profile.goalKcal = first.kcal; s.profile.goalProtein = p.protein; });
}
export function stopRoute() {
  setGrow((g) => { g.start = null; g.startKcal = null; g.extra = 0; });
}

// Keep the daily goal in step with the route (called when the app opens / Today shows). Returns a step change, if any.
export function routeTick(key = dayKey()) {
  const r = routeNow(key);
  if (!r) return null;
  const pr = S().profile;
  if (pr.goalKcal === r.cur.kcal && pr.goalProtein === r.p.protein) return null;
  const up = pr.goalKcal != null && r.cur.kcal > pr.goalKcal;
  mutate((s) => { s.profile.goalKcal = r.cur.kcal; s.profile.goalProtein = r.p.protein; });
  return up ? r.cur : null;
}

// Projection: weight per week for 26 weeks at the chosen pace (simple straight line from today's weight),
// and a muscle range. Real life wobbles; the dots of his real weigh-ins show the truth.
export function projection(p = plan(), weeks = 26) {
  if (!p.ready) return null;
  const pts = Array.from({ length: weeks + 1 }, (_, w) => Math.round((p.body.kg + p.weekly * w) * 10) / 10);
  const r1 = (x) => Math.round(x * 10) / 10;
  const month = (m) => {
    const gain = p.weekly * m * 4.33;
    const hi = Math.min(p.body.kg * 0.01 * m, gain * 0.85);
    const lo = Math.min(p.body.kg * 0.005 * m, hi * 0.6);
    return { kg: r1(p.body.kg + gain), mLo: r1(lo), mHi: r1(hi) };
  };
  return { pts, m3: month(3), m6: month(6), m12: month(12) };
}

// Is the scale following the route? Needs 2+ weigh-ins at least 14 days apart since the route began.
export function onTrack() {
  const g = grow();
  if (!g.start) return null;
  const ws = (S().weights || []).filter((w) => w.date >= addDays(g.start, -3));
  if (ws.length < 2) return null;
  const a = ws[0];
  const b = ws[ws.length - 1];
  const days = (parseKey(b.date) - parseKey(a.date)) / 86400000;
  if (days < 14) return null;
  const rate = ((b.kg - a.kg) / days) * 7; // kg per week
  const want = plan().weekly || 0.2;
  return { rate: Math.round(rate * 100) / 100, want: Math.round(want * 100) / 100, slow: rate < want * 0.4, fast: rate > want * 1.8 };
}
export const nudge = (kcal) => setGrow((g) => { g.extra = Math.max(-400, Math.min(800, (g.extra || 0) + kcal)); });

// Protein after a workout: 20–40 g (ISSN 2017). 20 g covers a short session on one or two muscle groups;
// whole-body sessions do better with 40 g (Macnaughton et al. 2016), so more muscle worked = more protein.
// A long or hard session moves it one step up. Bigger bodies (90 kg+) get 5 g more.
export function afterProtein({ groups = 2, minutes = 30, hard = false } = {}) {
  const kg = latestWeight()?.kg || 70;
  const why = [];
  let tier = groups >= 5 ? 2 : groups >= 3 ? 1 : 0;
  if (groups >= 5) why.push(tr('many muscles worked', 'mange muskler trent'));
  else if (groups >= 3) why.push(tr('several muscle groups', 'flere muskelgrupper'));
  else why.push(tr('one or two muscle groups', 'én eller to muskelgrupper'));
  if (minutes >= 45 || hard) { tier = Math.min(2, tier + 1); why.push(minutes >= 45 ? tr('a long session', 'en lang økt') : tr('it felt hard', 'den var tung')); }
  const g = [20, 30, 40][tier] + (kg >= 90 ? 5 : 0);
  return { g, tier, why };
}
