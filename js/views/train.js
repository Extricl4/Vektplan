// Train, as simple as it gets: today's workout with one big Start, "or do something else today",
// the week as seven dots, and your route to bigger muscles. Everything else lives under "More".
import { S, mutate } from '../store.js';
import { plannedActivity } from '../planner.js';
import { PLACES, PLACE_ORDER } from '../data/exercises.js';
import { PROGRAMS, FOCUS, FOCUS_ORDER } from '../data/programs.js';
import { equipChips, toggleGear } from './program.js';
import { howToSheet, needsLine } from './howto.js';
import { tr, L, shortDate, n0 } from '../i18n.js';
import { icon, tabbar, openSheet, closeSheet, toast } from '../ui.js';
import { esc, dayKey, addDays, startOfWeek, parseKey } from '../util.js';
import { nav } from '../nav.js';
import { healthDay, fmtSleep } from '../health.js';
import {
  programReady, training, workoutDef, activityName, exName, saveWorkout, kgFmt, currentPlace, setTodayPlace,
  planWorkoutsOn, ownWorkoutsOn, ownIcon, buildProgram, applyProgram, niceName, goalText, nextTraining, weekProgress, weekStreak,
  QUICK, QUICK_ORDER, pickedMuscles, setPicked, LEVELS,
} from '../training.js';
import { plan as growPlan, routeNow } from '../grow.js';

export { activityName, saveWorkout, niceName, goalText };

const iconFor = (id) => (id === 'walk' ? 'walk' : id === 'stretch' ? 'stretch' : id === 'rest' ? 'bed' : 'dumbbell');
const DAY_FULL = (k) => {
  const s = parseKey(k).toLocaleDateString(S().prefs.lang === 'nb' ? 'nb-NO' : 'en-GB', { weekday: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const exNames = (def) => def.ex.map((e) => exName(e.id)).join(' · ');

// ---------- Today ----------
function todayCard() {
  const key = dayKey();
  const act = plannedActivity(key);
  const def = workoutDef(act);
  const done = planWorkoutsOn(key);
  const own = ownWorkoutsOn(key);

  if (done.length || own.length) {
    const all = [...done.map((w) => niceName(activityName(w.wid, w.name))), ...own.map((w) => w.name)];
    return `<section class="card hero-train done">
      <div class="row" style="gap:14px"><span class="big-check" aria-hidden="true">${icon('check', 28, 'stroke-width="3"')}</span>
        <div><p class="eyebrow" style="margin:0">${tr('Today', 'I dag')}</p><h2 class="h1" style="font-size:26px">${tr('Done. Well done!', 'Ferdig. Bra jobba!')}</h2>
        <p class="small soft">${esc(all.join(', '))}</p></div></div>
    </section>`;
  }

  if (!def || act === 'rest') {
    const nx = nextTraining(key);
    return `<section class="card hero-train">
      <p class="eyebrow" style="margin:0">${tr('Today', 'I dag')}</p>
      <h2 class="h1" style="font-size:30px">${tr('Rest day', 'Hviledag')}</h2>
      <p class="soft" style="line-height:1.5">${tr('Muscles grow while you rest. Eating well today is your training.', 'Musklene vokser mens du hviler. Å spise godt i dag er treningen din.')}</p>
      ${nx ? `<div class="next-up">${icon('calendar', 18)}<span class="grow"><span class="tiny muted" style="display:block">${tr('Next training', 'Neste trening')}</span>
        <b>${nx.i === 1 ? tr('Tomorrow', 'I morgen') : esc(DAY_FULL(nx.k))}: ${esc(niceName(nx.def.name))}</b></span></div>` : ''}
    </section>`;
  }

  if (def.kind !== 'strength') {
    return `<section class="card hero-train">
      <p class="eyebrow" style="margin:0">${tr('Today', 'I dag')}</p>
      <h2 class="h1" style="font-size:30px">${esc(def.name)}</h2>
      <p class="soft">${esc(def.sub)}</p>
      <a class="btn primary big-start" href="#/workout/${act}">${icon('play', 22)} ${tr('Start', 'Start')}</a>
    </section>`;
  }

  const h = healthDay(key) || {};
  const tired = h.sleepMin != null && h.sleepMin < 360 && !h.sleepGuess;
  return `<section class="card hero-train" aria-label="${tr("Today's training", 'Dagens trening')}">
    <p class="eyebrow" style="margin:0">${tr('Today', 'I dag')}</p>
    <h2 class="h1" style="font-size:30px;line-height:1.1">${esc(niceName(def.name))}</h2>
    <p class="soft" style="line-height:1.5">${esc(exNames(def))}</p>
    <a class="btn primary big-start huge" href="#/workout/${act}">${icon('play', 24)} ${tr('Start', 'Start')}</a>
    ${tired ? `<div class="note amber">${icon('bed', 18)}<span>${tr(`Short night (${fmtSleep(h.sleepMin)}). The short version is just as good today.`, `Kort natt (${fmtSleep(h.sleepMin)}). Kortversjonen er like bra i dag.`)}</span></div>` : ''}
    <div class="row between"><span class="small muted">${icon('clock', 14, 'style="vertical-align:-2px"')} ${tr('about', 'ca.')} ${def.minutes} min</span>
      <a class="link-btn small" href="#/workout/${act}/light">${tr('Short version', 'Kortversjon')} →</a></div>
  </section>`;
}

// ---------- Flexible: pick a muscle group (or several) and train it today ----------
const MUSCLE_IC = { 'q-short': 'clock' };
function flexCard() {
  const key = dayKey();
  const rest = plannedActivity(key) === 'rest' || !workoutDef(plannedActivity(key));
  const tiles = [
    { id: 'q-pick', ic: 'sliders', name: tr('Pick muscles', 'Velg muskler') },
    ...QUICK_ORDER.map((id) => ({ id, ic: MUSCLE_IC[id] || 'dumbbell', name: L(QUICK[id].name) })),
    { id: 'stretch', ic: 'stretch', name: tr('Stretch', 'Tøying') },
  ];
  return `<section class="card tight">
    <h2 class="h3">${rest ? tr('Feel like training anyway?', 'Lyst til å trene likevel?') : tr('Rather do something else today?', 'Heller gjøre noe annet i dag?')}</h2>
    <p class="small muted" style="margin-top:-4px">${tr('Pick what you want to train. You see what to do and how much before you start.', 'Velg hva du vil trene. Du ser hva du skal gjøre og hvor mye før du starter.')}</p>
    <div class="flex-grid">${tiles.map((t) => `<button class="flex-tile ${t.id === 'q-pick' ? 'pick' : ''}" data-act="quick" data-id="${t.id}">${icon(t.ic, 22)}<span>${esc(t.name)}</span></button>`).join('')}</div>
    <a class="own-btn" href="#/trainlog">${icon('plus', 20)}<span class="grow"><b>${tr('Did something on your own?', 'Trent noe på egen hånd?')}</b><span>${tr('Log it: arms for 25 min, a run, football…', 'Logg det: armer i 25 min, løping, fotball…')}</span></span>${icon('chevR', 18)}</a>
  </section>`;
}

// What a quick session is, what to do and how much, then Start. "Pick yourself" lets him tick the muscles first.
function quickSheet(id) {
  const draw = () => {
    const def = workoutDef(id);
    const rest = (LEVELS[training().level] || LEVELS.gentle).rest;
    const picking = id === 'q-pick';
    const chosen = pickedMuscles();
    return `${picking ? `<p class="small soft">${tr('Tick the muscles you want today. The session is built from them.', 'Kryss av musklene du vil ha i dag. Økta bygges av dem.')}</p>
        <div class="chips">${FOCUS_ORDER.map((f) => `<button class="chip solid" aria-pressed="${chosen.includes(f)}" data-act="pm" data-v="${f}">${chosen.includes(f) ? icon('check', 13) + ' ' : ''}${esc(L(FOCUS[f].name))}</button>`).join('')}</div>`
      : QUICK[id]?.about ? `<p class="small soft" style="line-height:1.5">${esc(L(QUICK[id].about))}</p>` : ''}
      ${def ? `<p class="small muted">${def.ex.length} ${tr('exercises', 'øvelser')} · ${tr('about', 'ca.')} ${def.minutes} min${def.sub ? ` · ${esc(def.sub)}` : ''}</p>
      ${def.ex.length ? `<ol class="q-list">${def.ex.map((e) => `<li><button class="q-ex" data-act="how" data-id="${esc(e.id)}">
          <span class="grow" style="min-width:0"><b>${esc(exName(e.id))}</b><span>${goalText(e)}</span></span><span class="q" aria-label="${tr('How to do it', 'Slik gjør du')}">?</span></button></li>`).join('')}</ol>
        <p class="small soft" style="line-height:1.5">${tr(`A round = do it that many times in a row, then rest about ${rest} seconds. Stop each round with 1–3 more left in you. When the top number feels easy, take a bit more weight.`, `En runde = gjør den så mange ganger på rad, så pause ca. ${rest} sekunder. Stopp hver runde når du har 1–3 igjen i deg. Når det høyeste tallet føles lett, ta litt mer vekt.`)}</p>
        <p class="tiny muted">${tr('Tap an exercise to see how to do it.', 'Trykk på en øvelse for å se hvordan du gjør den.')}</p>
        <p class="small">${icon('dumbbell', 14, 'style="vertical-align:-2px"')} <b>${tr('You need', 'Du trenger')}:</b> ${esc(needsLine(def.ex.map((e) => e.id)))}</p>` : `<p class="small soft">${esc(def.sub || '')}</p>`}
      <button class="btn primary big-start" data-act="go" ${def.ex.length || def.kind !== 'strength' ? '' : 'disabled'}>${icon('play', 20)} ${tr('Start', 'Start')}</button>` : ''}`;
  };
  const title = id === 'q-pick' ? tr('Pick your muscles', 'Velg muskler') : id === 'stretch' ? tr('Stretch', 'Tøying') : L(QUICK[id]?.name || { en: '', nb: '' });
  openSheet({
    title: esc(title),
    html: draw(),
    actions: {
      how: (el) => howToSheet(el.dataset.id),
      pm: (el, e, sheet) => {
        const f = el.dataset.v;
        const cur = pickedMuscles();
        const next = cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f];
        if (!next.length) { toast(tr('Pick at least one.', 'Velg minst én.')); return; }
        setPicked(FOCUS_ORDER.filter((x) => next.includes(x)));
        sheet.querySelector('.col').innerHTML = draw();
      },
      go: () => { closeSheet(true); nav.go(`workout/${id}`); },
    },
  });
}

// ---------- The week as seven dots ----------
function weekCard() {
  const start = startOfWeek(dayKey());
  const today = dayKey();
  const wp = weekProgress(today);
  const ws = weekStreak(today);
  const days = Array.from({ length: 7 }, (_, i) => {
    const k = addDays(start, i);
    const def = workoutDef(plannedActivity(k));
    const planned = def?.kind === 'strength';
    const done = planWorkoutsOn(k).length > 0 || ownWorkoutsOn(k).length > 0;
    const label = parseKey(k).toLocaleDateString(S().prefs.lang === 'nb' ? 'nb-NO' : 'en-GB', { weekday: 'narrow' });
    return `<button class="wdot2 ${done ? 'done' : planned ? 'plan' : ''} ${k === today ? 'today' : ''} ${k < today ? 'past' : ''}" data-act="dayView" data-k="${k}" aria-label="${esc(DAY_FULL(k))}${done ? `: ${tr('trained', 'trent')}` : planned ? `: ${tr('training planned', 'trening planlagt')}` : ''}">
      <span class="c">${done ? icon('check', 16, 'stroke-width="3"') : planned ? icon('dumbbell', 14) : ''}</span><span class="l">${esc(label.toUpperCase())}</span></button>`;
  }).join('');
  return `<section class="card tight">
    <div class="row between"><h2 class="h3">${tr('This week', 'Denne uka')}</h2>
      <span class="small muted">${wp.target ? tr(`${Math.min(wp.done, 99)} of ${wp.target}`, `${Math.min(wp.done, 99)} av ${wp.target}`) : ''}${ws.weeks >= 2 ? ` · ${icon('flame', 13, 'style="vertical-align:-2px;color:var(--accent)"')} ${ws.weeks} ${tr('weeks', 'uker')}` : ''}</span></div>
    <div class="wdots">${days}</div>
  </section>`;
}

// ---------- My route (calories, protein, what to expect) ----------
function routeCard() {
  const r = routeNow();
  const p = growPlan();
  if (r) {
    return `<a class="card tight route-card" href="#/grow"><span class="plate-mini" aria-hidden="true">${icon('flame', 20)}</span>
      <span class="grow"><b>${tr('My route', 'Min vei')}</b><span>${n0(r.cur.kcal)} kcal · ${r.p.protein} g protein · ${tr(`step ${r.cur.i + 1} of ${r.list.length}`, `trinn ${r.cur.i + 1} av ${r.list.length}`)}</span></span>${icon('chevR', 18)}</a>`;
  }
  return `<a class="card tight route-card" href="#/grow"><span class="plate-mini" aria-hidden="true">${icon('flame', 20)}</span>
    <span class="grow"><b>${tr('Your route to bigger muscles', 'Veien din til større muskler')}</b><span>${p.ready ? tr(`About ${n0(p.target)} kcal and ${p.protein} g protein a day. See the plan`, `Ca. ${n0(p.target)} kcal og ${p.protein} g protein om dagen. Se planen`) : tr('How much to eat, protein, and what to expect', 'Hvor mye du bør spise, protein og hva du kan forvente')}</span></span>${icon('chevR', 18)}</a>`;
}

// ---------- No plan yet ----------
let custom = false;
let wiz = null;
const wizCfg = () => {
  const id = wiz.days === 2 ? 'start2' : wiz.days === 4 ? 'ul4' : wiz.focus.length ? 'focus3' : 'full3';
  return { id, place: wiz.place, focus: wiz.focus, days: PROGRAMS[id].days, level: 'gentle', reps: 'grow', rest: 'mix' };
};
const RECOMMENDED = () => ({ id: 'focus3', place: training().place || 'home', focus: ['biceps', 'core'], days: PROGRAMS.focus3.days, level: 'gentle', reps: 'grow', rest: 'mix' });

function previewRows(cfg) {
  const p = buildProgram(cfg);
  const byId = Object.fromEntries(p.sessions.map((s) => [s.id, s]));
  return p.days.map((d) => {
    const s = byId[p.schedule[d]];
    const n = new Date(2024, 0, 1 + d).toLocaleDateString(S().prefs.lang === 'nb' ? 'nb-NO' : 'en-GB', { weekday: 'long' });
    return `<div class="pp-row"><b>${esc(n.charAt(0).toUpperCase() + n.slice(1))}</b><span>${esc(niceName(s.name))}</span></div>`;
  }).join('');
}

function setupCard() {
  if (!custom) {
    return `<section class="card hero-train">
      <p class="eyebrow" style="margin:0">${tr('Your training plan', 'Treningsplanen din')}</p>
      <h2 class="h1" style="font-size:26px">${tr('Start with this', 'Start med denne')}</h2>
      <p class="soft" style="line-height:1.5">${tr('Three days a week. Whole body twice, and one day just for biceps and core.', 'Tre dager i uka. Hele kroppen to ganger, og én dag bare for biceps og mage.')}</p>
      <div class="plan-preview">${previewRows(RECOMMENDED())}<p class="tiny muted" style="margin:0">${tr('The other days are rest days.', 'De andre dagene er hviledager.')}</p></div>
      <button class="btn primary big-start" data-act="useRec">${icon('check', 20)} ${tr('Use this plan', 'Bruk denne planen')}</button>
      <button class="link-btn small center" data-act="custom">${tr('Or make my own (3 quick questions)', 'Eller lag min egen (3 raske spørsmål)')}</button>
    </section>`;
  }
  if (!wiz) wiz = { days: 3, place: training().place || 'home', focus: ['biceps', 'core'] };
  const DAYS = [[2, tr('2 days', '2 dager')], [3, tr('3 days', '3 dager')], [4, tr('4 days', '4 dager')]];
  return `<section class="card hero-train">
    <h2 class="h1" style="font-size:24px">${tr('Make your plan', 'Lag planen din')}</h2>
    <div class="q-block"><p class="q-title"><span class="q-n">1</span>${tr('How many days a week?', 'Hvor mange dager i uka?')}</p>
      <div class="seg">${DAYS.map(([n, l]) => `<button aria-pressed="${wiz.days === n}" data-act="wDays" data-v="${n}">${l}</button>`).join('')}</div></div>
    <div class="q-block"><p class="q-title"><span class="q-n">2</span>${tr('Where do you train?', 'Hvor trener du?')}</p>
      <div class="seg">${PLACE_ORDER.map((p) => `<button aria-pressed="${wiz.place === p}" data-act="wPlace" data-v="${p}">${esc(L(PLACES[p].name))}</button>`).join('')}</div>
      ${wiz.place === 'home' ? `<p class="tiny muted" style="margin:2px 0 0">${tr('What do you have at home? Nothing is fine too.', 'Hva har du hjemme? Ingenting er også helt fint.')}</p>${equipChips('home')}` : ''}</div>
    <div class="q-block"><p class="q-title"><span class="q-n">3</span>${tr('Which muscles do you want most?', 'Hvilke muskler vil du ha mest?')}</p>
      <div class="chips">${FOCUS_ORDER.map((f) => `<button class="chip solid" aria-pressed="${wiz.focus.includes(f)}" data-act="wFocus" data-v="${f}">${wiz.focus.includes(f) ? icon('check', 13) + ' ' : ''}${esc(L(FOCUS[f].name))}</button>`).join('')}</div></div>
    <div class="plan-preview">${previewRows(wizCfg())}</div>
    <button class="btn primary big-start" data-act="wUse">${icon('check', 20)} ${tr('Use this plan', 'Bruk denne planen')}</button>
    <button class="link-btn small center" data-act="custom">${tr('Back', 'Tilbake')}</button>
  </section>`;
}

export function render() {
  const active = S().activeWorkout;
  const ready = programReady();
  return `<div class="screen">
    <div class="blob b1"></div>
    <header class="head"><div class="titles"><h1 class="h1">${tr('Train', 'Trening')}</h1></div>
      <button class="icon-btn surface" data-act="more" aria-label="${tr('More', 'Mer')}">${icon('more', 20)}</button></header>
    ${active ? `<a class="banner" href="#/workout/${active.id}" style="text-decoration:none">${icon('play', 20)}<span class="grow">${tr('You have a session going', 'Du har en økt i gang')}: ${esc(niceName(activityName(active.id)))}. ${tr('Tap to continue.', 'Trykk for å fortsette.')}</span></a>` : ''}
    ${ready ? todayCard() : setupCard()}
    ${ready ? weekCard() : ''}
    ${flexCard()}
    ${routeCard()}
  </div>${tabbar('train')}`;
}

// ---------- Sheets ----------
function moreSheet() {
  const t = training();
  const row = (act, ic, title, sub) => `<button class="learn-row" data-act="${act}"><span class="plate-mini" aria-hidden="true">${icon(ic, 18)}</span><span class="grow"><b>${title}</b><span>${sub}</span></span>${icon('chevR', 16)}</button>`;
  openSheet({
    title: tr('More', 'Mer'),
    html: `<div class="col" style="gap:0">
      ${programReady() ? row('plan', 'sliders', tr('Change my plan', 'Endre planen min'), t.program ? esc(L(PROGRAMS[t.program.id]?.name || { en: '', nb: '' })) : tr('Days and sessions', 'Dager og økter')) : ''}
      ${row('place', 'home', tr('Place and equipment', 'Sted og utstyr'), esc(L(PLACES[currentPlace()].name)))}
      ${row('history', 'calendar', tr('What I have done', 'Det jeg har gjort'), tr('All your workouts', 'Alle øktene dine'))}
      ${row('guide', 'book', tr('How to do every exercise', 'Slik gjør du hver øvelse'), tr('Steps, tips and what you need', 'Steg, tips og hva du trenger'))}
      ${row('rules', 'sparkle', tr('How muscle grows', 'Slik vokser muskler'), tr('The 4 things that matter', 'De 4 tingene som betyr noe'))}
      ${row('fuel', 'leaf', tr('Food and training', 'Mat og trening'), tr('Before and after, protein powder, creatine', 'Før og etter, proteinpulver, kreatin'))}
      ${row('grow', 'flame', tr('My route', 'Min vei'), tr('Calories, protein, what to expect', 'Kalorier, protein, hva du kan forvente'))}
    </div>`,
    actions: {
      plan: () => { closeSheet(true); nav.go(t.program ? `program/${t.program.id}` : 'plan'); },
      place: () => { closeSheet(true); placeSheet(); },
      history: () => { closeSheet(true); historySheet(); },
      guide: () => { closeSheet(true); nav.go('guide'); },
      rules: () => { closeSheet(true); rulesSheet(); },
      fuel: () => { closeSheet(true); nav.go('fuel'); },
      grow: () => { closeSheet(true); nav.go('grow'); },
    },
  });
}

function historySheet() {
  const all = S().workouts.slice().reverse().slice(0, 40);
  openSheet({
    title: tr('What you have done', 'Det du har gjort'),
    html: all.length ? `<div class="list">${all.map((w) => `<button class="item" data-act="w" data-id="${w.id}">
      <span class="plate-mini" style="width:36px;height:36px" aria-hidden="true">${icon(w.own ? ownIcon(w.type) : iconFor(w.wid), 17)}</span>
      <span class="grow" style="min-width:0"><span class="t" style="display:block;font-weight:500">${esc(w.own ? w.name : niceName(activityName(w.wid, w.name)))}</span>
      <span class="s">${shortDate(parseKey(w.date))} · ${w.minutes} min</span></span>${icon('chevR', 16)}</button>`).join('')}</div>`
      : `<p class="soft">${tr('Nothing yet. Your first workout will show up here.', 'Ingenting ennå. Den første økta di dukker opp her.')}</p>`,
    actions: { w: (el) => { closeSheet(true); editWorkout(el.dataset.id); } },
  });
}

function editWorkout(id) {
  const w = S().workouts.find((x) => x.id === id);
  if (!w) return;
  if (w.own) { nav.go(`trainlog/${w.id}`); return; }
  const log = w.log || {};
  openSheet({
    title: esc(niceName(activityName(w.wid, w.name))),
    html: `<p class="small muted">${shortDate(parseKey(w.date))} · ${w.minutes} min</p>
      ${Object.keys(log).length ? `<div class="list">${Object.entries(log).map(([exId, sets]) => `<div class="item" style="justify-content:space-between;gap:10px"><span>${esc(exName(exId))}</span>
        <span class="small muted num" style="text-align:right">${sets.map((x) => `${x.r}${x.kg ? ` × ${kgFmt(x.kg)}` : ''}`).join(' · ')}</span></div>`).join('')}</div>` : ''}
      <button class="btn danger" data-act="del">${icon('trash', 18)} ${tr('Delete', 'Slett')}</button>`,
    actions: { del: () => { mutate((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); }); closeSheet(); toast(tr('Deleted.', 'Slettet.')); nav.rerender(); } },
  });
}

function rulesSheet() {
  openSheet({
    title: tr('How muscle grows', 'Slik vokser muskler'),
    html: `<ol class="rules-list">
      <li><b>${tr('Close to hard.', 'Nesten tungt.')}</b> ${tr('The last couple of times in a round should feel heavy, but you still do the movement nicely.', 'De siste par gangene i en runde skal kjennes tunge, men du gjør fortsatt bevegelsen fint.')}</li>
      <li><b>${tr('A little more over time.', 'Litt mer over tid.')}</b> ${tr('When it gets easy, the app suggests a bit more weight or a harder version.', 'Når det blir lett, foreslår appen litt mer vekt eller en tyngre variant.')}</li>
      <li><b>${tr('Food and sleep build it.', 'Mat og søvn bygger det.')}</b> ${tr('Muscle is built after training. Eat enough and get your protein.', 'Muskler bygges etter treningen. Spis nok og få i deg protein.')}</li>
      <li><b>${tr('Show up.', 'Møt opp.')}</b> ${tr('2 sessions every week beats 5 one week and none the next. The short version counts.', '2 økter hver uke slår 5 én uke og ingen den neste. Kortversjonen teller.')}</li>
    </ol>
    <button class="btn primary" data-act="ok">${tr('Got it', 'Skjønner')}</button>`,
    actions: { ok: () => closeSheet() },
  });
}

function placeSheet() {
  const draw = () => {
    const place = currentPlace();
    return `<p class="small soft" style="line-height:1.45">${tr("Where are you today? The exercises change to fit what's there.", 'Hvor er du i dag? Øvelsene tilpasses det som finnes der.')}</p>
      <div class="seg">${PLACE_ORDER.map((p) => `<button aria-pressed="${place === p}" data-act="pl" data-v="${p}">${esc(L(PLACES[p].name))}</button>`).join('')}</div>
      <p class="label">${tr('Equipment there', 'Utstyr der')}</p>
      ${equipChips(place)}
      <button class="btn primary" data-act="done">${tr('Done', 'Ferdig')}</button>`;
  };
  openSheet({
    title: tr('Place and equipment', 'Sted og utstyr'),
    html: draw(),
    actions: {
      pl: (el, e, sheet) => { setTodayPlace(el.dataset.v); sheet.querySelector('.col').innerHTML = draw(); },
      gear: (el, e, sheet) => { toggleGear(el.dataset.p, el.dataset.e); sheet.querySelector('.col').innerHTML = draw(); },
      done: () => closeSheet(),
    },
    onClose: () => nav.rerender(),
  });
}

// Any day of the week: what it is, and do it now if you like.
function daySheet(k) {
  const act = plannedActivity(k);
  const def = workoutDef(act);
  const done = [...planWorkoutsOn(k), ...ownWorkoutsOn(k)];
  openSheet({
    title: `${esc(DAY_FULL(k))} ${shortDate(parseKey(k))}`,
    html: `${done.length ? `<div class="note">${icon('check', 18)}<span>${tr('Trained', 'Trent')}: ${esc(done.map((w) => (w.own ? w.name : niceName(activityName(w.wid, w.name)))).join(', '))}</span></div>` : ''}
      ${def ? `<p class="h3">${esc(niceName(def.name))}</p>
        ${def.ex.length ? `<ol class="how-steps">${def.ex.map((e) => `<li><button class="link-btn" style="padding:0;min-height:0;text-align:left" data-act="how" data-id="${esc(e.id)}">${esc(exName(e.id))}</button></li>`).join('')}</ol>
          <p class="small muted">${tr('You need', 'Du trenger')}: ${esc(needsLine(def.ex.map((e) => e.id)))}</p>` : `<p class="small soft">${esc(def.sub)}</p>`}
        <button class="btn primary" data-act="go">${icon('play', 18)} ${k === dayKey() ? tr('Start', 'Start') : tr('Do this one now', 'Ta denne nå')}</button>`
      : `<p class="soft">${tr('Rest day in your plan.', 'Hviledag i planen din.')}</p>`}`,
    actions: {
      how: (el) => howToSheet(el.dataset.id),
      go: () => { closeSheet(); nav.go(`workout/${act}`); },
    },
  });
}

export const actions = {
  more: () => moreSheet(),
  quick: (el) => quickSheet(el.dataset.id),
  dayView: (el) => daySheet(el.dataset.k),
  useRec: () => {
    applyProgram(RECOMMENDED());
    toast(tr('Your plan is ready. Today is at the top.', 'Planen din er klar. Dagens trening står øverst.'), 2600);
    nav.scrollTo(0);
    nav.rerender();
  },
  custom: () => { custom = !custom; nav.rerender(); },
  wDays: (el) => { wiz.days = Number(el.dataset.v); nav.rerender(); },
  wPlace: (el) => { wiz.place = el.dataset.v; nav.rerender(); },
  wFocus: (el) => { const f = el.dataset.v; wiz.focus = wiz.focus.includes(f) ? wiz.focus.filter((x) => x !== f) : [...wiz.focus, f]; nav.rerender(); },
  gear: (el) => { toggleGear(el.dataset.p, el.dataset.e); nav.rerender(); },
  wUse: () => {
    applyProgram(wizCfg());
    mutate((s) => { s.training.place = wiz.place; });
    wiz = null;
    custom = false;
    toast(tr('Your plan is ready. Today is at the top.', 'Planen din er klar. Dagens trening står øverst.'), 2600);
    nav.scrollTo(0);
    nav.rerender();
  },
};
