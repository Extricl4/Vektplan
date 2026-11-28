import { S } from '../store.js';
import { tr, dayShort, shortDate, unitName } from '../i18n.js';
import { icon, tabbar } from '../ui.js';
import { esc, dayKey, addDays, parseKey } from '../util.js';
import { totalsCard, timeline, diaryActions } from './diary.js';
import { dayChart, legend } from './charts.js';


export function fmtQty(q, unit) {
  if (q == null) return '';
  if (unit === 'l' && q < 1) return fmtQty(q * 1000, 'ml');
  if (unit === 'ml' && q >= 1000) return fmtQty(q / 1000, 'l');
  if (unit === 'g' && q >= 1000) return `${(Math.round(q / 100) / 10).toLocaleString(S().prefs.lang === 'nb' ? 'nb-NO' : 'en-GB')} kg`;
  if (unit === 'can' && q > 1) unit = 'cans';
  let v = q;
  if (unit === 'g' || unit === 'ml') v = q >= 20 ? Math.round(q / 5) * 5 : Math.round(q);
  const whole = Math.floor(v + 1e-9);
  const frac = v - whole;
  const fracStr = Math.abs(frac - 0.25) < 0.07 ? '¼' : Math.abs(frac - 0.5) < 0.07 ? '½' : Math.abs(frac - 0.75) < 0.07 ? '¾' : Math.abs(frac - 1 / 3) < 0.05 ? '⅓' : Math.abs(frac - 2 / 3) < 0.05 ? '⅔' : '';
  let num;
  if (unit === 'g' || unit === 'ml' || unit === 'cm') num = String(Math.round(v));
  else if (fracStr) num = whole ? `${whole}${fracStr}` : fracStr;
  else if (frac < 0.07) num = String(whole);
  else num = (Math.round(v * 10) / 10).toLocaleString(S().prefs.lang === 'nb' ? 'nb-NO' : 'en-GB');
  const u = unitName(unit);
  return u ? `${num} ${u}` : num;
}

// One day in the diary, with arrows to go back in time.
function diaryTab(key) {
  const today = dayKey();
  const label = key === today ? tr('Today', 'I dag') : key === addDays(today, -1) ? tr('Yesterday', 'I går') : `${dayShort(parseKey(key))} ${shortDate(parseKey(key))}`;
  const calm = S().prefs.calm;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  return `<div class="daynav"><a class="icon-btn surface" href="#/food/diary/${addDays(key, -1)}" aria-label="${tr('Previous day', 'Forrige dag')}">${icon('chevL', 20)}</a>
      <span class="grow">${esc(label)}</span>
      ${key < today ? `<a class="icon-btn surface" href="#/food/diary/${addDays(key, 1)}" aria-label="${tr('Next day', 'Neste dag')}">${icon('chevR', 20)}</a>` : '<span style="width:44px"></span>'}</div>
    ${totalsCard(key, { link: false })}
    <a class="btn primary" href="#/log${key === today ? '' : `/${key}`}" style="min-height:54px">${icon('plus', 18)} ${key === today ? tr('Log what you ate', 'Logg det du spiste') : tr(`Add food to ${label.toLowerCase()}`, `Legg til mat for ${label.toLowerCase()}`)}</a>
    ${timeline(key)}
    ${S().prefs.calm ? '' : `<section class="card tight" aria-label="${tr('Last 7 days', 'Siste 7 dager')}">
      <div class="row between"><h2 class="h3">${tr('Last 7 days', 'Siste 7 dager')}</h2><a class="link-btn small" href="#/progress">${tr('More', 'Mer')} →</a></div>
      ${dayChart(week.slice().reverse(), { label: tr('Calories per day, split into protein, carbs and fat', 'Kalorier per dag, delt i protein, karbo og fett'), selected: key })}
      ${legend([[tr('No macro info', 'Uten makroinfo'), 'background:var(--c-unknown)']])}
      <p class="tiny muted">${tr('Each bar is one day. The number under it is protein. Tap a day to open it.', 'Hver søyle er én dag. Tallet under er protein. Trykk på en dag for å åpne den.')}</p></section>`}`;
}

export function render(ctx) {
  const [tab, arg] = ctx.params;
  const key = tab === 'diary' && /^\d{4}-\d{2}-\d{2}$/.test(arg || '') && arg <= dayKey() ? arg : dayKey();
  return `<div class="screen">
    <div class="blob b1"></div>
    <header class="head"><h1 class="h1">${tr('Food', 'Mat')}</h1></header>
    ${diaryTab(key)}
  </div>${tabbar('food')}`;
}

export const actions = {
  ...diaryActions,
};
