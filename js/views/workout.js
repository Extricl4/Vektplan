// Workout runner: one exercise at a time, reps and weight per set, what you did last time,
// rest timer, swap or add exercises on the fly, and a calm summary with refuel ideas at the end.
import { S, mutate } from '../store.js';
import { tr, L, n1, shortDate } from '../i18n.js';
import { icon, toast, confirmSheet, openSheet, closeSheet } from '../ui.js';
import { niceName, goalText, workoutDef, getEx, exName, groupName, lastLog, progressHint, alternatives, restSeconds, saveWorkout, activityName, newBests, kgFmt, currentPlace, setTodayPlace, resolveList, easierOf, harderOf } from '../training.js';
import { PLACES, PLACE_ORDER } from '../data/exercises.js';
import { workoutCheer } from '../encourage.js';
import { howToSheet, needsLine, videoURL } from './howto.js';
import { HOWTO, cueSteps } from '../data/howto.js';
import { weighted, kgStep } from '../data/exercises.js';
import { esc, parseKey, dayKey } from '../util.js';
import { nav } from '../nav.js';
import { exercisePicker } from './session.js';
import { refuelSheet } from './fuel.js';

let tick = null;
let rest = null; // { until, total }
let countdown = null; // { until, total }
let adjust = false; // show the reps/weight steppers
let autoNext = false; // all rounds done: go to the next exercise when the rest ends
const lastValue = {}; // reps/seconds you last chose per exercise (this session)
const lastKg = {};

// Where the reps stepper starts: what you did last time (within the range), else the middle of the range.
function startValue(exId, item, ex) {
  if (ex?.mode === 'time') return item.reps || ex.def;
  if (item.lo && item.hi) {
    const prev = lastLog(exId)?.sets?.[0]?.r;
    return prev ? Math.max(item.lo, Math.min(item.hi, prev)) : Math.round((item.lo + item.hi) / 2);
  }
  return item.reps || ex?.def || 10;
}

// Minutes for a strength session. If it was left open (phone locked, forgot to finish),
// count about 3 minutes per set instead of the hours since it started.
function setCount(a) {
  return Object.values(a.sets || {}).reduce((n, arr) => n + arr.length, 0);
}
function sessionMinutes(a) {
  const elapsed = (Date.now() - a.started) / 60000;
  return elapsed > 120 ? Math.max(5, Math.min(90, setCount(a) * 3)) : elapsed;
}
function walkElapsed(a) {
  return (a.walkMs || 0) + (a.walkStart ? Date.now() - a.walkStart : 0);
}
function walkMinutes(a) {
  const m = walkElapsed(a) / 60000;
  return m > 300 ? 60 : m;
}
function listOf(a) {
  if (Array.isArray(a.list) && a.list.length) return a.list;
  return workoutDef(a.id)?.ex || [];
}
function buildLog(a) {
  const log = {};
  for (const [exId, reps] of Object.entries(a.sets || {})) {
    if (!reps.length) continue;
    log[exId] = reps.map((r, i) => {
      const kg = a.kg?.[exId]?.[i];
      return kg ? { r, kg } : { r };
    });
  }
  return log;
}

function saveActive(a, quiet = false) {
  if (a.id === 'walk') {
    saveWorkout('walk', Math.max(1, walkMinutes(a)));
    return null;
  }
  const log = buildLog(a);
  const ts = Date.now();
  const bests = newBests(log, ts);
  saveWorkout(a.id, sessionMinutes(a), setCount(a), Object.keys(log).length ? { log } : {});
  return quiet ? null : { minutes: Math.max(1, Math.round(sessionMinutes(a))), sets: setCount(a), bests, exercises: Object.keys(log).length, cheer: workoutCheer(setCount(a), bests.length) };
}

export function enter(ctx) {
  const id = ctx.params[0];
  const light = ctx.params[1] === 'light';
  const def = workoutDef(id);
  if (!def) return;
  const a = S().activeWorkout;
  if (a && a.id !== id) {
    // Starting something else: keep what was already done in the other session.
    if (a.id === 'walk' ? walkElapsed(a) >= 60000 : setCount(a) > 0) {
      saveActive(a, true);
      toast(tr(`Saved your ${activityName(a.id)} first.`, `Lagret ${activityName(a.id)} først.`), 2600);
    }
  }
  if (!a || a.id !== id) {
    rest = null;
    countdown = null;
    mutate((s) => {
      s.activeWorkout = { id, started: Date.now(), ex: 0, list: def.ex.map((e) => ({ ...e, ...(light ? { sets: 1 } : {}) })), sets: {}, kg: {}, walkStart: null, walkMs: 0, light, place: def.place || null };
    });
  }
}

function mmss(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function walkView(a) {
  const running = !!a.walkStart;
  return `<div class="screen no-tabs">
    <header class="head"><button class="icon-btn surface" data-act="leave" aria-label="${tr('Close', 'Lukk')}">${icon('x', 20)}</button>
      <div class="grow"><h1 class="h2">${tr('Walk', 'Gåtur')}</h1><p class="small muted">${tr('Easy pace. Fresh air helps the stomach too.', 'Rolig tempo. Frisk luft hjelper magen også.')}</p></div></header>
    <section class="card" style="align-items:center;padding:34px 18px;gap:18px">
      <div class="ex-visual" style="width:100%">${icon('walk', 56)}</div>
      <p id="walk-time" class="num" style="font-size:56px;font-weight:700;letter-spacing:-0.03em">${mmss(walkElapsed(a))}</p>
      <div class="btns" style="width:100%">
        <button class="btn ${running ? 'secondary' : 'primary'}" data-act="walkToggle">${icon(running ? 'pause' : 'play', 18)} ${running ? tr('Pause', 'Pause') : walkElapsed(a) ? tr('Continue', 'Fortsett') : tr('Start', 'Start')}</button>
        <button class="btn secondary" data-act="walkDone" ${!running && walkElapsed(a) < 1000 ? 'disabled' : ''}>${icon('check', 18)} ${tr('Finish training', 'Fullfør treningen')}</button></div>
    </section>
    <p class="small muted center">${tr('The timer keeps going if you lock your phone.', 'Tiden går videre selv om du låser telefonen.')}</p>
  </div>`;
}

function kgText(kg) {
  return kg ? kgFmt(kg) : tr('body weight', 'kroppsvekt');
}


// One exercise at a time, few numbers: how to do it (right there), one plain instruction, round dots,
// one big "Done" button. Rest runs by itself and, when all rounds are done, the next exercise comes by itself.
function exerciseView(a) {
  const def = workoutDef(a.id);
  const list = listOf(a);
  const idx = Math.min(a.ex, list.length - 1);
  const item = list[idx];
  if (!item) return emptyView(a, def);
  const exId = item.id;
  const ex = getEx(exId) || { name: { en: exId, nb: exId }, groups: [], mode: 'reps', def: 10, cue: { en: '', nb: '' }, equip: ['none'] };
  const sets = a.sets?.[exId] || [];
  const kgs = a.kg?.[exId] || [];
  const isTime = ex.mode === 'time';
  const target = { sets: item.sets || 3, reps: item.reps || ex.def, ...(item.lo && item.hi && !isTime ? { lo: item.lo, hi: item.hi } : {}) };
  const value = lastValue[exId] ?? startValue(exId, item, ex);
  const inList = new Set(list.map((e) => e.id));
  const easier = !inList.has(easierOf(exId)) ? easierOf(exId) : null;
  const harder = !inList.has(harderOf(exId)) ? harderOf(exId) : null;
  const wantsKg = weighted(ex);
  const hint = wantsKg ? progressHint(exId, target) : null;
  const lastTop = Math.max(0, ...(lastLog(exId)?.sets || []).map((x) => x.kg || 0));
  const kg = lastKg[exId] ?? (kgs.length ? kgs[kgs.length - 1] : lastTop || 0);
  const isLast = idx === list.length - 1;
  const mobility = def.kind === 'mobility';
  const goalMet = sets.length >= target.sets;
  const h = HOWTO[exId];
  const steps = h ? L(h.steps).split('|') : cueSteps(L(ex.cue));
  const perDb = (ex.equip || []).includes('dumbbell') && !(ex.equip || []).includes('barbell');
  const next = list[idx + 1];
  const doLine = isTime ? tr(`Hold for ${value} seconds`, `Hold i ${value} sekunder`) : tr(`Do it ${value} times`, `Gjør den ${value} ganger`);
  return `<div class="screen no-tabs">
    <header class="col" style="gap:10px">
      <div class="row"><button class="icon-btn surface" data-act="leave" aria-label="${tr('Close', 'Lukk')}">${icon('x', 20)}</button>
        <div class="grow" style="min-width:0"><p class="small muted">${esc(niceName(def.name))}${a.light ? ` · ${tr('short version', 'kortversjon')}` : ''}</p>
          <p class="h3">${tr(`Exercise ${idx + 1} of ${list.length}`, `Øvelse ${idx + 1} av ${list.length}`)}</p></div>
        <button class="icon-btn surface" data-act="overview" aria-label="${tr('All exercises', 'Alle øvelser')}">${icon('list', 20)}</button></div>
      <div class="meals-bar">${list.map((e, i) => `<span class="${(a.sets?.[e.id] || []).length >= (e.sets || 1) ? 'done' : i === idx ? 'now' : ''}"></span>`).join('')}</div>
    </header>

    ${rest ? `<section class="card rest-card">
      <div class="timer-ring big"><svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="40" fill="none" stroke="var(--surface2)" stroke-width="7"/>
        <circle id="rest-ring" cx="48" cy="48" r="40" fill="none" stroke="var(--accent-line)" stroke-width="7" stroke-linecap="round" stroke-dasharray="251.3" stroke-dashoffset="0"/></svg>
        <span class="v" id="rest-v">${mmss(rest.until - Date.now())}</span></div>
      <div class="grow"><p class="h2">${tr('Rest', 'Pause')}</p><p class="small muted" style="line-height:1.45">${autoNext && next ? tr(`Breathe. Next up: ${exName(next.id)}.`, `Pust. Neste: ${exName(next.id)}.`) : tr('Breathe and sip some water.', 'Pust og ta en slurk vann.')}</p>
        <button class="btn tiny secondary" style="margin-top:8px" data-act="skipRest">${tr('Ready, go on', 'Klar, fortsett')}</button></div>
    </section>` : ''}

    <section class="card ex-card">
      <h1 class="h1" style="font-size:28px;line-height:1.1">${esc(L(ex.name))}</h1>
      <ol class="how-steps">${steps.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${h?.tip ? `<p class="small" style="color:var(--amber);line-height:1.45">${icon('info', 14, 'style="vertical-align:-2px"')} ${esc(L(h.tip))}</p>` : ''}
      ${idx === 0 && !sets.length && !mobility ? `<p class="small soft">${icon('dumbbell', 14, 'style="vertical-align:-2px"')} <b>${tr('You need', 'Du trenger')}:</b> ${esc(needsLine(list.map((e) => e.id)))}</p>` : ''}
      <div class="row wrap" style="gap:8px">
        <a class="btn tiny secondary" href="${esc(videoURL(exId))}" target="_blank" rel="noopener">${icon('play', 14)} ${tr('Video', 'Video')}</a>
        ${easier && !mobility ? `<button class="btn tiny secondary" data-act="variant" data-id="${easier}">${tr('Too hard', 'For tungt')}</button>` : ''}
        ${harder && !mobility ? `<button class="btn tiny secondary" data-act="variant" data-id="${harder}">${tr('Too easy', 'For lett')}</button>` : ''}
        ${mobility ? '' : `<button class="btn tiny secondary" data-act="swap">${icon('swap', 14)} ${tr('Swap', 'Bytt')}</button>`}</div>
    </section>


    <section class="card do-card ${goalMet ? 'met' : ''}" aria-label="${tr('Rounds', 'Runder')}">
      <div class="round-dots" aria-label="${tr(`${sets.length} of ${target.sets} rounds done`, `${sets.length} av ${target.sets} runder gjort`)}">${Array.from({ length: Math.max(target.sets, sets.length) }, (_, i) => `<i class="${i < sets.length ? 'on' : i === sets.length && !goalMet ? 'now' : ''}">${i < sets.length ? icon('check', 14, 'stroke-width="3"') : i + 1}</i>`).join('')}</div>
      ${goalMet ? `<p class="h2 center">${tr('Nice work!', 'Bra jobba!')}</p>
        <button class="btn primary big-start" data-act="${isLast ? 'finish' : 'next'}">${isLast ? `${icon('check', 20)} ${tr('Finish training', 'Fullfør treningen')}` : `${tr(`Next: ${exName(next.id)}`, `Neste: ${exName(next.id)}`)} ${icon('chevR', 20)}`}</button>
        <button class="link-btn small center" data-act="logset">${icon('plus', 14)} ${tr('One more round', 'En runde til')}</button>`
      : `<p class="do-line">${doLine}${wantsKg && kg ? ` <span class="kg-chip" data-act="kgType" role="button" tabindex="0">${tr('with', 'med')} ${kgFmt(kg)}${perDb ? ` ${tr('each', 'hver')}` : ''}</span>` : ''}</p>
        <p class="small muted center" style="margin-top:-4px">${isTime ? tr('Breathe calmly. Stop if it hurts.', 'Pust rolig. Stopp hvis det gjør vondt.') : tr('Calm and controlled. Stop when you have about 2 left in you.', 'Rolig og kontrollert. Stopp når du har ca. 2 igjen i deg.')}</p>
        ${wantsKg && !kg ? `<button class="link-btn small center" data-act="kgType">${tr('Using weights? Add the weight (optional)', 'Bruker du vekter? Legg inn vekten (valgfritt)')}</button>` : ''}
        ${hint?.kg && kg < hint.kg ? `<div class="note">${icon('sparkle', 18)}<div class="grow col" style="gap:6px"><span>${tr(`Last time you did all of it. Try ${kgFmt(hint.kg)} today?`, `Sist klarte du alt. Prøve ${kgFmt(hint.kg)} i dag?`)}</span>
          <button class="btn tiny secondary" style="align-self:flex-start" data-act="useKg" data-kg="${hint.kg}">${tr(`Yes, ${kgFmt(hint.kg)}`, `Ja, ${kgFmt(hint.kg)}`)}</button></div></div>` : ''}
        ${hint?.harder ? `<div class="note">${icon('sparkle', 18)}<div class="grow col" style="gap:6px"><span>${tr(`Last time you did all of it. Ready for ${exName(hint.harder)}?`, `Sist klarte du alt. Klar for ${exName(hint.harder)}?`)}</span>
          <button class="btn tiny secondary" style="align-self:flex-start" data-act="variant" data-id="${hint.harder}">${tr('Try it today', 'Prøv i dag')}</button></div></div>` : ''}
        ${isTime ? `<button class="btn primary big-start" data-act="countdown">${icon('clock', 20)} ${countdown ? `<span id="cd-v">${mmss(countdown.until - Date.now())}</span>` : tr(`Start ${value} sec`, `Start ${value} sek`)}</button>
          <button class="link-btn small center" data-act="logset">${tr('Done without the timer', 'Ferdig uten tidtaker')}</button>`
          : `<button class="btn primary big-start" data-act="logset">${icon('check', 22, 'stroke-width="3"')} ${tr('Done', 'Ferdig')}</button>`}
        <button class="link-btn small center" data-act="adjust">${adjust ? tr('Hide', 'Skjul') : isTime ? tr('Held longer or shorter? Change it', 'Holdt lenger eller kortere? Endre') : tr('Did more or fewer? Change it', 'Klarte flere eller færre? Endre')}</button>
        ${adjust ? `<div class="row between"><span class="small" style="font-weight:600">${isTime ? tr('Seconds', 'Sekunder') : tr('Times', 'Ganger')}</span>
          <div class="stepper"><button data-act="val" data-d="${isTime ? -5 : -1}" aria-label="${tr('Less', 'Mindre')}">−</button><span class="v num" style="font-size:20px">${value}</span><button data-act="val" data-d="${isTime ? 5 : 1}" aria-label="${tr('More', 'Mer')}">+</button></div></div>
          ${wantsKg ? `<div class="row between"><span class="small" style="font-weight:600">${tr('Weight', 'Vekt')}${perDb ? `<span class="tiny muted" style="display:block;font-weight:400">${tr('per dumbbell', 'per manual')}</span>` : ''}</span>
          <div class="stepper"><button data-act="kg" data-d="${-kgStep(ex)}" aria-label="${tr('Lighter', 'Lettere')}">−</button><span class="v num kgv" role="button" tabindex="0" data-act="kgType" style="font-size:20px;min-width:80px">${kg ? kgFmt(kg) : '– kg'}</span><button data-act="kg" data-d="${kgStep(ex)}" aria-label="${tr('Heavier', 'Tyngre')}">+</button></div></div>` : ''}` : ''}`}
      ${sets.length && !goalMet ? `<button class="link-btn small center" data-act="unset" data-i="${sets.length - 1}">${tr('Undo last round', 'Angre siste runde')}</button>` : ''}
    </section>

    <div class="row between" style="gap:10px">
      ${idx > 0 ? `<button class="link-btn small" data-act="prev">${icon('chevL', 14)} ${tr('Previous', 'Forrige')}</button>` : '<span></span>'}
      ${!goalMet && !isLast ? `<button class="link-btn small" data-act="next">${tr('Skip this one', 'Hopp over denne')} ${icon('chevR', 14)}</button>` : ''}
    </div>
    <button class="link-btn" style="align-self:center" data-act="finish">${tr('Feeling sick or tired? End here. It still counts.', 'Kvalm eller sliten? Avslutt her. Det teller likevel.')}</button>
  </div>`;
}

function emptyView(a, def) {
  return `<div class="screen no-tabs">
    <header class="head"><button class="icon-btn surface" data-act="leave" aria-label="${tr('Close', 'Lukk')}">${icon('x', 20)}</button><h1 class="h2 grow">${esc(def.name)}</h1></header>
    <section class="card"><p class="soft">${tr('This session has no exercises yet.', 'Denne økten har ingen øvelser ennå.')}</p>
      <button class="btn primary" data-act="addEx">${icon('plus', 18)} ${tr('Add an exercise', 'Legg til en øvelse')}</button></section></div>`;
}

export function render(ctx) {
  const a = S().activeWorkout;
  if (!a || !workoutDef(a.id) || a.id !== ctx.params[0]) {
    return `<div class="screen no-tabs"><p>${tr('No workout running.', 'Ingen økt pågår.')}</p><a class="btn primary" href="#/train">${tr('Back to training', 'Til trening')}</a></div>`;
  }
  return a.id === 'walk' ? walkView(a) : exerciseView(a);
}

function startTick() {
  clearInterval(tick);
  tick = setInterval(() => {
    const a = S().activeWorkout;
    if (!a) return;
    if (a.id === 'walk') {
      const el = document.getElementById('walk-time');
      if (el) el.textContent = mmss(walkElapsed(a));
      return;
    }
    if (rest) {
      const left = rest.until - Date.now();
      const el = document.getElementById('rest-v');
      const ringEl = document.getElementById('rest-ring');
      if (el) el.textContent = mmss(left);
      if (ringEl) ringEl.setAttribute('stroke-dashoffset', String(Number(ringEl.getAttribute('stroke-dasharray') || 144.5) * (1 - Math.max(0, left) / rest.total)));
      if (left <= 0) {
        rest = null;
        try { navigator.vibrate?.(200); } catch (e) { /* not on iOS */ }
        if (autoNext) goNext();
        else {
          toast(tr('Rest done. Next round when you are ready.', 'Pausen er over. Neste runde når du er klar.'));
          nav.rerender();
        }
      }
    }
    if (countdown) {
      const left = countdown.until - Date.now();
      const el = document.getElementById('cd-v');
      if (el) el.textContent = mmss(left);
      if (left <= 0) {
        countdown = null;
        logSet();
        toast(tr('Time! Round done.', 'Tiden er ute! Runden er ferdig.'));
      }
    }
  }, 250);
}

export function mount() {
  startTick();
}

export function unmount() {
  clearInterval(tick);
}

function current() {
  const a = S().activeWorkout;
  const list = listOf(a);
  const idx = Math.min(a.ex, list.length - 1);
  const item = list[idx];
  return { a, def: workoutDef(a.id), list, idx, item, exId: item?.id, ex: getEx(item?.id) };
}

function logSet() {
  const { exId, ex, item, def } = current();
  if (!exId) return;
  const value = lastValue[exId] ?? startValue(exId, item, ex);
  const kgs = S().activeWorkout.kg?.[exId] || [];
  const lastTop = Math.max(0, ...(lastLog(exId)?.sets || []).map((x) => x.kg || 0));
  const kg = weighted(ex) ? lastKg[exId] ?? (kgs.length ? kgs[kgs.length - 1] : lastTop || 0) : 0;
  mutate((s) => {
    const a = s.activeWorkout;
    (a.sets[exId] ||= []).push(value);
    a.kg ||= {};
    (a.kg[exId] ||= []).push(kg || 0);
  });
  const done = (S().activeWorkout.sets[exId] || []).length >= (item.sets || 3);
  const list = listOf(S().activeWorkout);
  const isLast = S().activeWorkout.ex >= list.length - 1;
  adjust = false;
  autoNext = done && !isLast;
  const restSec = def.kind === 'mobility' ? 0 : restSeconds();
  if (restSec && !(done && isLast)) rest = { until: Date.now() + restSec * 1000, total: restSec * 1000 };
  else if (autoNext) { goNext(); return; }
  nav.rerender();
  if (rest) nav.scrollTo(0);
}

// All rounds done and the rest is over: on to the next exercise by itself.
function goNext() {
  rest = null;
  countdown = null;
  autoNext = false;
  adjust = false;
  mutate((s) => { s.activeWorkout.ex = Math.min(listOf(s.activeWorkout).length - 1, s.activeWorkout.ex + 1); });
  const { exId } = current();
  if (exId) toast(tr(`Next: ${exName(exId)}`, `Neste: ${exName(exId)}`), 1600);
  nav.rerender();
  nav.scrollTo(0);
}

function finish() {
  const a = S().activeWorkout;
  if (!a) return;
  const summary = saveActive(a);
  mutate((s) => { s.activeWorkout = null; });
  rest = null;
  countdown = null;
  nav.go('train');
  setTimeout(() => refuelSheet(summary), 120);
}

function overviewSheet() {
  const a = S().activeWorkout;
  const list = listOf(a);
  openSheet({
    title: tr('Exercises', 'Øvelser'),
    html: `<div class="list">${list.map((e, i) => {
      const done = (a.sets?.[e.id] || []).length;
      return `<button class="item" data-act="jump" data-i="${i}"><span class="n num" style="width:26px;font-weight:700;color:${i === a.ex ? 'var(--accent)' : 'var(--muted)'}">${i + 1}</span>
        <span class="grow"><span class="t" style="display:block;font-weight:500">${esc(exName(e.id))}</span><span class="s">${goalText(e)}</span></span>
        <span class="small num ${done >= e.sets ? '' : 'muted'}" style="${done >= e.sets ? 'color:var(--accent);font-weight:700' : ''}">${done}/${e.sets}${done >= e.sets ? ' ✓' : ''}</span></button>`;
    }).join('')}</div>
      <button class="btn outline" data-act="add">${icon('plus', 18)} ${tr('Add an exercise to this workout', 'Legg til en øvelse i økten')}</button>`,
    actions: {
      jump: (el) => {
        const i = Number(el.dataset.i);
        rest = null;
        countdown = null;
        mutate((s) => { s.activeWorkout.ex = i; });
        closeSheet(true);
        nav.rerender();
        nav.scrollTo(0);
      },
      add: () => { closeSheet(true); addExercise(); },
    },
  });
}

function addExercise() {
  exercisePicker({
    title: tr('Add to this workout', 'Legg til i økten'),
    onPick: (id) => {
      const ex = getEx(id);
      mutate((s) => {
        const a = s.activeWorkout;
        a.list = listOf(a).map((e) => ({ ...e }));
        a.list.push({ id, sets: 2, reps: ex?.def || 10 });
        a.ex = a.list.length - 1;
      });
      toast(tr('Added.', 'Lagt til.'));
      nav.rerender();
    },
  });
}

function swapSheet() {
  const { exId, idx } = current();
  const taken = new Set(listOf(S().activeWorkout).map((e) => e.id));
  const alts = alternatives(exId, S().activeWorkout.place || currentPlace()).filter((id) => !taken.has(id)).slice(0, 12);
  openSheet({
    title: tr('Swap for today', 'Bytt for i dag'),
    html: `<p class="small soft">${tr('Same muscles, different exercise. Your plan stays as it is.', 'Samme muskler, annen øvelse. Planen din blir som den er.')}</p>
      ${alts.length ? `<div class="list">${alts.map((id) => `<button class="item" data-act="pick" data-id="${id}"><span class="grow"><span class="t" style="display:block;font-weight:500">${esc(exName(id))}</span>
        <span class="s">${esc(getEx(id).groups.slice(0, 2).map(groupName).join(' · '))}</span></span>${icon('chevR', 16)}</button>`).join('')}</div>`
        : `<p class="small muted">${tr('No other exercises for these muscles with your equipment.', 'Ingen andre øvelser for disse musklene med utstyret ditt.')}</p>`}
      <button class="btn outline" data-act="any">${tr('Pick any exercise', 'Velg en hvilken som helst øvelse')}</button>`,
    actions: {
      pick: (el) => { doSwap(idx, el.dataset.id); closeSheet(); },
      any: () => {
        closeSheet(true);
        exercisePicker({ title: tr('Swap for today', 'Bytt for i dag'), onPick: (id) => doSwap(idx, id) });
      },
    },
  });
}

function doSwap(idx, id) {
  const ex = getEx(id);
  mutate((s) => {
    const a = s.activeWorkout;
    a.list = listOf(a).map((e) => ({ ...e }));
    const old = a.list[idx];
    a.list[idx] = { id, sets: old.sets, reps: ex?.mode === 'time' ? ex.def : old.hi || ex?.def || old.reps, ...(old.lo ? { lo: old.lo, hi: old.hi } : {}), ...(old.focus ? { focus: true } : {}) };
  });
  rest = null;
  countdown = null;
  toast(tr(`Swapped to ${exName(id)}.`, `Byttet til ${exName(id)}.`));
  nav.rerender();
}

export const actions = {
  leave: () => nav.go('train'),
  variant: (el) => { const { idx } = current(); doSwap(idx, el.dataset.id); },
  how: () => { const { exId } = current(); howToSheet(exId); },
  placePick: () => {
    const a = S().activeWorkout;
    const cur = a.place || currentPlace();
    openSheet({
      title: tr('Where are you training?', 'Hvor trener du?'),
      html: `<p class="small soft">${tr('Exercises you have not started change to fit the equipment there.', 'Øvelser du ikke har begynt på, endres så de passer utstyret der.')}</p>
        <div class="col">${PLACE_ORDER.map((p) => `<button class="choice" aria-pressed="${cur === p}" data-act="p" data-v="${p}">${esc(L(PLACES[p].name))}</button>`).join('')}</div>`,
      actions: {
        p: (b) => {
          const place = b.dataset.v;
          setTodayPlace(place);
          mutate((s) => {
            const w = s.activeWorkout;
            // Keep exercises you've already logged sets for; re-pick the rest for this place.
            const marked = listOf(w).map((e) => ((w.sets?.[e.id] || []).length && e.slot ? { ...e, slot: undefined, keepSlot: e.slot } : e));
            w.list = resolveList(marked, place).map(({ keepSlot, ...e }) => (keepSlot ? { ...e, slot: keepSlot } : e));
            w.place = place;
          });
          closeSheet();
          toast(tr('Updated for where you are.', 'Tilpasset der du er.'));
          nav.rerender();
        },
      },
    });
  },
  overview: () => overviewSheet(),
  addEx: () => addExercise(),
  swap: () => swapSheet(),
  val: (el) => {
    const { exId, ex, item } = current();
    const cur = lastValue[exId] ?? startValue(exId, item, ex);
    lastValue[exId] = Math.max(1, Math.min(ex.mode === 'time' ? 600 : 100, cur + Number(el.dataset.d)));
    nav.rerender();
  },
  kg: (el) => {
    const { exId, a } = current();
    const kgs = a.kg?.[exId] || [];
    const lastTop = Math.max(0, ...(lastLog(exId)?.sets || []).map((x) => x.kg || 0));
    const cur = lastKg[exId] ?? (kgs.length ? kgs[kgs.length - 1] : lastTop || 0);
    lastKg[exId] = Math.max(0, Math.min(400, Math.round((cur + Number(el.dataset.d)) * 10) / 10));
    nav.rerender();
  },
  kgType: () => {
    const { exId, ex, a } = current();
    const kgs = a.kg?.[exId] || [];
    const cur = lastKg[exId] ?? (kgs.length ? kgs[kgs.length - 1] : 0);
    openSheet({
      title: tr('Weight', 'Vekt'),
      html: `<div class="field"><label for="kg-in">${esc(exName(exId))} (kg)</label>
        <input id="kg-in" class="input" type="text" inputmode="decimal" autocomplete="off" value="${cur ? String(cur).replace('.', S().prefs.lang === 'nb' ? ',' : '.') : ''}"></div>
        <button class="btn primary" data-act="ok">${tr('Use this weight', 'Bruk denne vekten')}</button>`,
      actions: {
        ok: (b, e, sheet) => {
          const v = parseFloat(String(sheet.querySelector('#kg-in').value).replace(',', '.'));
          if (!(v >= 0 && v <= 400)) { toast(tr('That weight looks off.', 'Den vekten ser feil ut.')); return; }
          lastKg[exId] = Math.round(v * 10) / 10;
          closeSheet();
          nav.rerender();
        },
      },
      onMount: (sheet) => setTimeout(() => sheet.querySelector('#kg-in')?.select(), 250),
    });
  },
  useKg: (el) => {
    const { exId } = current();
    lastKg[exId] = Number(el.dataset.kg);
    nav.rerender();
  },
  logset: () => { countdown = null; logSet(); },
  unset: (el) => {
    const { exId } = current();
    const i = Number(el.dataset.i);
    mutate((s) => {
      s.activeWorkout.sets[exId]?.splice(i, 1);
      s.activeWorkout.kg?.[exId]?.splice(i, 1);
    });
    nav.rerender();
  },
  countdown: () => {
    if (countdown) { countdown = null; nav.rerender(); return; }
    const { exId, ex, item } = current();
    const secs = lastValue[exId] ?? item.reps ?? ex.def;
    rest = null;
    countdown = { until: Date.now() + secs * 1000, total: secs * 1000 };
    nav.rerender();
  },
  skipRest: () => { rest = null; if (autoNext) goNext(); else nav.rerender(); },
  adjust: () => { adjust = !adjust; nav.rerender(); },
  restPlus: () => {
    if (rest) { rest.until += 15000; rest.total += 15000; }
    nav.rerender();
  },
  next: () => goNext(),
  prev: () => {
    rest = null;
    countdown = null;
    autoNext = false;
    mutate((s) => { s.activeWorkout.ex = Math.max(0, s.activeWorkout.ex - 1); });
    nav.rerender();
  },
  finish: async () => {
    const a = S().activeWorkout;
    if (!a) return;
    if (!setCount(a) && a.id !== 'walk') {
      const ok = await confirmSheet({
        title: tr('End the workout?', 'Avslutte økten?'),
        text: tr('No rounds are done yet. Save it anyway as a short session?', 'Ingen runder er gjort ennå. Lagre likevel som en kort økt?'),
        yes: tr('Save it', 'Lagre'),
        no: tr('Keep going', 'Fortsett'),
      });
      if (!ok) return;
    }
    finish();
  },
  walkToggle: () => {
    mutate((s) => {
      const a = s.activeWorkout;
      if (a.walkStart) { a.walkMs += Date.now() - a.walkStart; a.walkStart = null; }
      else a.walkStart = Date.now();
    });
    nav.rerender();
  },
  walkDone: () => finish(),
};

export { activityName };
