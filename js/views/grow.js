// "Min vei" — your route to bigger muscles: what your body uses, what to eat, protein, the step-by-step route,
// and what to expect (weight and muscle), with your real weigh-ins next to the projection.
import { S, mutate, latestWeight, addWeight } from '../store.js';
import { tr, L, n0 } from '../i18n.js';
import { icon, toast } from '../ui.js';
import { esc, dayKey, addDays, parseKey } from '../util.js';
import { nav } from '../nav.js';
import { weightSheet } from './progress.js';
import { SUPER, SUPER_CATS } from '../data/superfoods.js';
import { foodById, foodItem, freeItem, itemKcal, itemMacros } from '../amount.js';
import { logItems } from '../nutrition.js';
import {
  ACT, ACT_ORDER, PACE, PACE_ORDER, grow, setGrow, plan, steps, routeNow, startRoute, stopRoute, projection, onTrack, nudge, afterProtein,
} from '../grow.js';

const dec = (v) => String(v).replace('.', S().prefs.lang === 'nb' ? ',' : '.');
const kgTxt = (v) => `${dec(Math.round(v * 10) / 10)} kg`;
let editing = false;
let supCat = 'dense';
let lastSf = null; // { key, logId, name, until }

export function enter() { editing = !plan().ready; }

function aboutCard(p) {
  const g = grow();
  const b = p.body;
  if (!editing && p.ready) {
    return `<button class="card tight about-row" data-act="edit">
      <span class="grow" style="min-width:0"><span class="tiny muted" style="display:block">${tr('About you', 'Om deg')}</span>
      <b>${b.age} ${tr('years', 'år')} · ${b.cm} cm · ${kgTxt(b.kg)} · ${esc(L(ACT[g.act].name).toLowerCase())}</b></span>
      <span class="link">${tr('Change', 'Endre')}</span></button>`;
  }
  return `<section class="card">
    <h2 class="h3">${tr('About you', 'Om deg')}</h2>
    <p class="tiny muted">${tr('Used only to estimate. Stays on your phone.', 'Brukes bare til å regne ut. Blir på telefonen din.')}</p>
    <div class="seg"><button aria-pressed="${g.sex !== 'f'}" data-act="sex" data-v="m">${tr('Man', 'Mann')}</button><button aria-pressed="${g.sex === 'f'}" data-act="sex" data-v="f">${tr('Woman', 'Kvinne')}</button></div>
    <div class="grid3">
      <label class="field" style="margin:0"><span class="tiny muted">${tr('Age', 'Alder')}</span><input class="input num" type="number" inputmode="numeric" min="14" max="90" value="${b.age || ''}" data-change="age"></label>
      <label class="field" style="margin:0"><span class="tiny muted">${tr('Height (cm)', 'Høyde (cm)')}</span><input class="input num" type="number" inputmode="numeric" min="120" max="230" value="${b.cm || ''}" data-change="cm"></label>
      <label class="field" style="margin:0"><span class="tiny muted">${tr('Weight (kg)', 'Vekt (kg)')}</span><input class="input num" type="number" inputmode="decimal" step="0.1" min="30" max="250" value="${b.kg || ''}" data-change="kg"></label>
    </div>
    <p class="label" style="margin:4px 0 0">${tr('How active are you?', 'Hvor aktiv er du?')}</p>
    <div class="opt-list">${ACT_ORDER.map((a) => `<button class="opt-line" aria-pressed="${g.act === a}" data-act="act" data-v="${a}"><b>${esc(L(ACT[a].name))}</b><span>${esc(L(ACT[a].sub))}</span></button>`).join('')}</div>
    ${p.ready ? `<button class="btn primary" data-act="doneEdit">${icon('check', 18)} ${tr('Done', 'Ferdig')}</button>` : `<p class="small soft">${tr('Fill in age, height and weight to see your numbers.', 'Fyll inn alder, høyde og vekt for å se tallene dine.')}</p>`}
  </section>`;
}

function goalCard(p) {
  const g = grow();
  const proj = projection(p);
  return `<section class="card hero-train">
    <p class="eyebrow" style="margin:0">${tr('Your daily goal to grow', 'Dagsmålet ditt for å vokse')}</p>
    <div class="goal-two">
      <div><span class="big num">${n0(p.target)}</span><span class="unit">kcal</span><span class="tiny muted">${tr('a day', 'om dagen')}</span></div>
      <div><span class="big num">${p.protein}</span><span class="unit">g</span><span class="tiny muted">${tr('protein a day', 'protein om dagen')}</span></div>
    </div>
    <p class="small soft" style="line-height:1.5">${tr(`Your body uses about <b>${n0(p.maintain)} kcal</b> a day. To grow you eat a little more: <b>+${n0(p.target - p.maintain)}</b>.`, `Kroppen din bruker ca. <b>${n0(p.maintain)} kcal</b> om dagen. For å vokse spiser du litt mer: <b>+${n0(p.target - p.maintain)}</b>.`)}</p>
    <p class="label" style="margin:2px 0 0">${tr('How fast?', 'Hvor fort?')}</p>
    <div class="opt-row">${PACE_ORDER.map((k) => `<button class="opt" aria-pressed="${g.pace === k}" data-act="pace" data-v="${k}"><b>${esc(L(PACE[k].name))}</b><span>+${dec(Math.round(PACE[k].pct * p.body.kg * 100) / 100)} kg/${tr('wk', 'uke')}</span></button>`).join('')}</div>
    <p class="tiny muted">${esc(L(PACE[g.pace].sub))}. ${tr(`In 3 months: about ${kgTxt(proj.m3.kg)}. In 6 months: about ${kgTxt(proj.m6.kg)}.`, `Om 3 måneder: ca. ${kgTxt(proj.m3.kg)}. Om 6 måneder: ca. ${kgTxt(proj.m6.kg)}.`)}</p>
  </section>`;
}

// ---------- From where you are to the goal ----------
function sfItems(sf) {
  if (sf.free) return [freeItem(L(sf.name), sf.free.kcal, { m: sf.free.m, fodmap: 'check' })];
  return sf.items.map(([id, amt, unit]) => { const f = foodById(id); return f ? foodItem(f, amt, unit) : null; }).filter(Boolean);
}
function sfNums(sf) {
  const its = sfItems(sf);
  return { kcal: Math.round(its.reduce((a, i) => a + itemKcal(i), 0)), p: Math.round(its.reduce((a, i) => a + ((itemMacros(i) || [0])[0] || 0), 0)) };
}

function stepCard(p) {
  const r = routeNow();
  const now = r ? r.list[0].kcal : p.now;
  const steps = r ? r.list : null;
  const weeks = (r ? r.list.length - 1 : Math.ceil(Math.max(0, p.target - (now || p.target)) / 200)) * 2;
  const ex = ['pb', 'milk', 'wal'].map((id) => SUPER.find((x) => x.id === id));
  return `<section class="card soft step-card">
    <h2 class="h2" style="font-size:21px">${tr("You don't have to get there today", 'Du trenger ikke dit i dag')}</h2>
    <p class="soft" style="line-height:1.55">${now ? tr(`You eat about <b>${n0(now)} kcal</b> now. ${n0(p.target)} is the goal, not tomorrow's job. Going up a little every two weeks, you get there in about <b>${weeks} weeks</b>, and that is completely fine.`, `Du spiser ca. <b>${n0(now)} kcal</b> nå. ${n0(p.target)} er målet, ikke jobben i morgen. Går du opp litt annenhver uke, er du der om ca. <b>${weeks} uker</b>, og det er helt greit.`)
      : tr(`${n0(p.target)} is the goal, not tomorrow's job. You go up a little every two weeks.`, `${n0(p.target)} er målet, ikke jobben i morgen. Du går opp litt annenhver uke.`)}</p>
    <p class="small" style="font-weight:700;margin:2px 0 0">${tr('Step 1 is just +200 kcal a day. That is one of these:', 'Steg 1 er bare +200 kcal om dagen. Det er én av disse:')}</p>
    <div class="col" style="gap:6px">${ex.map((sf) => { const nn = sfNums(sf); return `<div class="sf-mini"><span class="grow">${esc(L(sf.name))}</span><b class="num">${nn.kcal} kcal</b></div>`; }).join('')}</div>
    <p class="tiny muted">${tr('More light, energy-packed foods below.', 'Flere lette, energirike ting under.')}</p>
  </section>`;
}

function superCard() {
  const list = SUPER.filter((x) => x.cat === supCat);
  const undo = lastSf && lastSf.until > Date.now();
  return `<section class="card" id="superfoods">
    <h2 class="h3">${tr('Superfoods: a lot from a little', 'Superfood: mye fra lite')}</h2>
    <p class="small soft" style="line-height:1.5">${tr('Small, light and low FODMAP at these portions. Tap + to log it as eaten.', 'Små, lette og lav-FODMAP i disse mengdene. Trykk + for å logge det som spist.')}</p>
    <div class="seg">${SUPER_CATS.map(([k, n]) => `<button aria-pressed="${supCat === k}" data-act="sfCat" data-v="${k}">${esc(L(n))}</button>`).join('')}</div>
    <div class="sf-list">${list.map((sf) => {
      const nn = sfNums(sf);
      return `<div class="sf-row ${sf.star ? 'star' : ''}">
        <div class="grow" style="min-width:0"><b>${sf.star ? `${icon('sparkle', 14, 'style="vertical-align:-2px;color:var(--accent)"')} ` : ''}${esc(L(sf.name))}</b>
          <span class="sf-nums"><b class="num">${nn.kcal} kcal</b>${nn.p >= 3 ? ` · ${nn.p} g protein` : ''}${sf.check ? ` · <span style="color:var(--amber)">${tr('check', 'sjekk')}</span>` : ''}</span>
          <span class="sf-how">${esc(L(sf.how))}</span></div>
        <button class="sf-add" data-act="sfAdd" data-id="${sf.id}" aria-label="${tr('Log', 'Logg')} ${esc(L(sf.name))}">${icon('plus', 20)}</button></div>`;
    }).join('')}</div>
    ${undo ? `<button class="link-btn small" data-act="sfUndo" style="align-self:flex-start">${tr(`Undo "${lastSf.name}"`, `Angre «${lastSf.name}»`)}</button>` : ''}
  </section>`;
}

function routeCard(p) {
  const r = routeNow();
  const list = r ? r.list : steps(p);
  const track = onTrack();
  return `<section class="card">
    <div class="row between"><h2 class="h3">${tr('Your route', 'Ruten din')}</h2>${r ? `<span class="badge accent">${tr(`Step ${r.cur.i + 1} of ${r.list.length}`, `Trinn ${r.cur.i + 1} av ${r.list.length}`)}</span>` : ''}</div>
    <p class="small soft" style="line-height:1.5">${p.now != null && !r
      ? tr(`You eat about <b>${n0(p.now)} kcal</b> a day now (from your diary). Jumping straight to ${n0(p.target)} is hard on a stomach that gets full fast, so you go up a little every two weeks.`, `Du spiser ca. <b>${n0(p.now)} kcal</b> om dagen nå (fra dagboka). Å hoppe rett til ${n0(p.target)} er tungt for en mage som blir fort mett, så du går opp litt annenhver uke.`)
      : tr('Small steps up every two weeks, so your stomach can get used to it.', 'Små steg opp annenhver uke, så magen rekker å venne seg til det.')}</p>
    <ol class="route">${list.map((s) => {
      const state = r ? (s.i < r.cur.i ? 'done' : s.i === r.cur.i ? 'now' : '') : (s.i === 0 ? 'now' : '');
      const when = s.last ? tr('Goal', 'Mål') : s.i === 0 ? tr('Weeks 1–2', 'Uke 1–2') : tr(`Weeks ${s.i * 2 + 1}–${s.i * 2 + 2}`, `Uke ${s.i * 2 + 1}–${s.i * 2 + 2}`);
      return `<li class="${state}"><span class="dot" aria-hidden="true">${state === 'done' ? icon('check', 12, 'stroke-width="3"') : ''}</span>
        <span class="grow"><b>${when}</b>${state === 'now' && r ? ` <span class="tiny" style="color:var(--accent);font-weight:700">${tr('you are here', 'du er her')}</span>` : ''}</span>
        <span class="num">${n0(s.kcal)} kcal</span></li>`;
    }).join('')}</ol>
    ${r ? `${r.next ? `<p class="small muted">${tr(`Next step in ${r.nextIn} ${r.nextIn === 1 ? 'day' : 'days'}. Your daily goal moves up by itself.`, `Neste trinn om ${r.nextIn} ${r.nextIn === 1 ? 'dag' : 'dager'}. Dagsmålet ditt flytter seg opp av seg selv.`)}</p>` : `<p class="small" style="color:var(--accent);font-weight:600">${tr('You are at your goal level. Now just keep it up.', 'Du er på målnivået. Nå er det bare å holde det.')}</p>`}
      ${track?.slow ? `<div class="note amber">${icon('info', 18)}<div class="grow col" style="gap:8px"><span>${tr(`Your weight is moving slower than the route (${track.rate} kg/week). Bodies differ; a little more food usually fixes it.`, `Vekta går saktere enn ruten (${track.rate} kg/uke). Kropper er forskjellige; litt mer mat pleier å løse det.`)}</span><button class="btn small secondary" data-act="nudge" data-v="150">${tr('Add 150 kcal to the goal', 'Legg 150 kcal til målet')}</button></div></div>` : ''}
      ${track?.fast ? `<div class="note">${icon('info', 18)}<div class="grow col" style="gap:8px"><span>${tr(`You are gaining faster than planned (${track.rate} kg/week). That is fine early on. If you want it calmer:`, `Du går opp raskere enn planen (${track.rate} kg/uke). Det er helt greit i starten. Vil du ta det roligere:`)}</span><button class="btn small secondary" data-act="nudge" data-v="-100">${tr('Lower the goal by 100 kcal', 'Senk målet med 100 kcal')}</button></div></div>` : ''}
      <button class="link-btn small" data-act="stop" style="align-self:flex-start">${tr('Stop the route', 'Stopp ruten')}</button>`
      : `<button class="btn primary big-start" data-act="start">${icon('play', 20)} ${tr('Start the route', 'Start ruten')}</button>
        <p class="tiny muted center">${tr('Sets your daily calorie and protein goals. You can stop any time.', 'Setter kalori- og proteinmålene dine. Du kan stoppe når du vil.')}</p>`}
  </section>`;
}

// Weight chart: past weigh-ins (dots) and the projection (dashed line), plus the healthy-weight line.
function chart(p) {
  const proj = projection(p);
  const past = (S().weights || []).filter((w) => w.date >= addDays(dayKey(), -84));
  const today = parseKey(dayKey());
  const pastPts = past.map((w) => ({ x: (parseKey(w.date) - today) / (7 * 86400000), y: w.kg }));
  const W = 340; const H = 190; const padL = 34; const padR = 10; const padT = 12; const padB = 26;
  const xMin = pastPts.length ? Math.max(-12, Math.min(-2, ...pastPts.map((q) => q.x))) : 0;
  const xMax = 26;
  const ys = [...proj.pts, ...pastPts.map((q) => q.y), p.healthyMin];
  const yMin = Math.floor(Math.min(...ys) - 1);
  const yMax = Math.ceil(Math.max(...ys) + 1);
  const X = (x) => padL + ((x - xMin) / (xMax - xMin)) * (W - padL - padR);
  const Y = (y) => padT + (1 - (y - yMin) / (yMax - yMin)) * (H - padT - padB);
  const line = proj.pts.map((y, w) => `${w ? 'L' : 'M'}${X(w).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const ticks = [];
  for (let v = Math.ceil(yMin); v <= yMax; v += Math.max(1, Math.round((yMax - yMin) / 4))) ticks.push(v);
  const months = [0, 3, 6].map((m) => ({ x: X(m * 4.33), l: m === 0 ? tr('Today', 'I dag') : tr(`${m} mo`, `${m} mnd`), a: m === 6 ? 'end' : 'middle' }));
  return `<svg class="grow-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tr('Expected weight over the next 6 months', 'Forventet vekt de neste 6 månedene')}">
    ${ticks.map((v) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${padL - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${v}</text>`).join('')}
    ${p.healthyMin > yMin && p.healthyMin < yMax ? `<line x1="${padL}" x2="${W - padR}" y1="${Y(p.healthyMin)}" y2="${Y(p.healthyMin)}" class="hl"/><text x="${W - padR}" y="${Y(p.healthyMin) - 5}" text-anchor="end" class="hlt">${tr('healthy weight starts', 'normal vekt starter')}</text>` : ''}
    <line x1="${X(0)}" x2="${X(0)}" y1="${padT}" y2="${H - padB}" class="today"/>
    <path d="${line}" class="proj"/>
    ${pastPts.map((q) => `<circle cx="${X(q.x).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="3.6" class="real"/>`).join('')}
    <circle cx="${X(26).toFixed(1)}" cy="${Y(proj.pts[26]).toFixed(1)}" r="4.5" class="end"/>
    ${months.map((m) => `<text x="${m.a === 'end' ? W - padR : m.x}" y="${H - 8}" text-anchor="${m.a}" class="ax">${m.l}</text>`).join('')}
  </svg>`;
}

function expectCard(p) {
  const proj = projection(p);
  return `<section class="card">
    <h2 class="h3">${tr('What you can expect', 'Hva du kan forvente')}</h2>
    ${chart(p)}
    <div class="legend-row"><span><i class="lg proj"></i>${tr('the route', 'ruten')}</span><span><i class="lg real"></i>${tr('your weigh-ins', 'veiingene dine')}</span><span><i class="lg hl"></i>${tr('healthy weight', 'normal vekt')}</span></div>
    <div class="expect">
      <div><span class="tiny muted">${tr('In 3 months', 'Om 3 måneder')}</span><b>${kgTxt(proj.m3.kg)}</b><span class="small soft">${tr(`muscle: ~${proj.m3.mLo}–${proj.m3.mHi} kg`, `muskler: ca. ${String(proj.m3.mLo).replace('.', ',')}–${String(proj.m3.mHi).replace('.', ',')} kg`)}</span></div>
      <div><span class="tiny muted">${tr('In 6 months', 'Om 6 måneder')}</span><b>${kgTxt(proj.m6.kg)}</b><span class="small soft">${tr(`muscle: ~${proj.m6.mLo}–${proj.m6.mHi} kg`, `muskler: ca. ${String(proj.m6.mLo).replace('.', ',')}–${String(proj.m6.mHi).replace('.', ',')} kg`)}</span></div>
      <div><span class="tiny muted">${tr('In a year', 'Om et år')}</span><b>${kgTxt(proj.m12.kg)}</b><span class="small soft">${tr(`muscle: ~${proj.m12.mLo}–${proj.m12.mHi} kg`, `muskler: ca. ${String(proj.m12.mLo).replace('.', ',')}–${String(proj.m12.mHi).replace('.', ',')} kg`)}</span></div>
    </div>
    <p class="tiny muted" style="line-height:1.5">${tr('Muscle comes when three things happen together: training 2–3 times a week, eating your calories, and getting your protein. Beginners grow fastest, so the first year is the best one to start.', 'Muskler kommer når tre ting skjer sammen: trening 2–3 ganger i uka, nok mat, og nok protein. Nybegynnere vokser raskest, så det første året er det beste å starte.')}
      ${p.bmi < 18.5 ? ` ${tr(`Your BMI is ${dec(p.bmi)}, just under the healthy range, which starts at ${kgTxt(p.healthyMin)} for your height. Reaching that is a great first milestone.`, `BMI-en din er ${String(p.bmi).replace('.', ',')}, rett under normalområdet, som starter på ${kgTxt(p.healthyMin)} for høyden din. Å nå det er en flott første milepæl.`)}` : ''}</p>
    <button class="btn secondary" data-act="weigh">${icon('scale', 18)} ${tr('Log today\'s weight', 'Logg dagens vekt')}</button>
  </section>`;
}

function proteinCard(p) {
  const s = afterProtein({ groups: 2, minutes: 25 });
  const m = afterProtein({ groups: 4, minutes: 35 });
  const l = afterProtein({ groups: 6, minutes: 40 });
  return `<section class="card">
    <h2 class="h3">${tr('Protein, made simple', 'Protein, enkelt forklart')}</h2>
    <p class="small soft" style="line-height:1.5">${tr(`The day matters most: about <b>${p.protein} g</b> spread over the day (4–5 times ~${Math.round(p.protein / 4.5 / 5) * 5} g). After training, a bit extra right away helps:`, `Dagen betyr mest: ca. <b>${p.protein} g</b> fordelt utover dagen (4–5 ganger à ca. ${Math.round(p.protein / 4.5 / 5) * 5} g). Etter trening hjelper litt ekstra med en gang:`)}</p>
    <div class="ptable">
      <div><span>${tr('Short session, 1–2 muscle groups', 'Kort økt, 1–2 muskelgrupper')}</span><b>${s.g} g</b></div>
      <div><span>${tr('Normal session, several groups', 'Vanlig økt, flere grupper')}</span><b>${m.g} g</b></div>
      <div><span>${tr('Long or whole-body session', 'Lang økt eller hele kroppen')}</span><b>${l.g} g</b></div>
    </div>
    <p class="tiny muted">${tr('After each workout the app tells you the number for that session, and you log it with one tap.', 'Etter hver økt sier appen hvor mye for akkurat den økta, og du logger det med ett trykk.')}</p>
  </section>`;
}

function tipsCard() {
  const T = [
    ['clock', tr('Eat a little every 2–3 hours. Six small times beat three big meals when you get full fast. A reminder on your phone helps.', 'Spis litt hver 2.–3. time. Seks små ganger er bedre enn tre store måltider når du blir fort mett. En påminnelse på telefonen hjelper.')],
    ['leaf', tr('Drink some of your calories. Milk, shakes and nutrition drinks often go down easier than food.', 'Drikk noen av kaloriene. Melk, shakes og næringsdrikk går ofte lettere ned enn mat.')],
    ['plus', tr('Make what you already eat richer: oil on rice, butter on potatoes, cheese on bread, peanut butter on toast.', 'Gjør det du allerede spiser rikere: olje på ris, smør på poteter, ost på brødskiva, peanøttsmør på toast.')],
    ['info', tr('Don\'t drink a lot of water right before or with food. It fills the stomach. Drink between meals instead.', 'Ikke drikk mye vann rett før eller til maten. Det fyller magen. Drikk heller mellom måltidene.')],
    ['heart', tr('Big portions of fibre and salad fill you up fast. It is okay to choose white rice and pasta and smaller salads for now.', 'Store porsjoner fiber og salat fyller fort. Det er helt greit å velge hvit ris og pasta og mindre salat i denne perioden.')],
    ['sun', tr('Feeling queasy? Cold food often goes down easier than warm. Sit up for a while after eating.', 'Kvalm? Kald mat går ofte lettere ned enn varm. Sitt oppreist en stund etter maten.')],
    ['bed', tr('Sleep is when muscle is built. 7–9 hours if you can.', 'Søvn er når musklene bygges. 7–9 timer om du kan.')],
  ];
  return `<section class="card tight"><h2 class="h3">${tr('When you get full fast', 'Når du blir fort mett')}</h2>
    ${T.map(([ic, t]) => `<div class="tip-row">${icon(ic, 18)}<span class="small">${esc(t)}</span></div>`).join('')}
    <div class="note amber" style="margin-top:4px">${icon('heart', 18)}<span class="small" style="line-height:1.5">${tr('Years of nausea and only managing small amounts is something your GP should help with, not something you have to push through alone. Ask for a referral to a clinical dietitian (klinisk ernæringsfysiolog). They can also look at nutrition drinks and why your stomach reacts.', 'Flere år med kvalme og å bare klare små mengder er noe fastlegen bør hjelpe deg med, ikke noe du må presse deg gjennom alene. Be om henvisning til klinisk ernæringsfysiolog. De kan også se på næringsdrikker og hvorfor magen reagerer.')}</span></div>
    <p class="tiny muted" style="line-height:1.5">${tr('All numbers here are estimates; bodies differ by 10–15 %. Your weigh-ins show what really happens, and the route adjusts.', 'Alle tall her er anslag; kropper er forskjellige med 10–15 %. Veiingene dine viser hva som faktisk skjer, og ruten justeres.')}</p>
    <p class="tiny muted">${tr('Based on: Mifflin–St Jeor (energy), Iraki et al. 2019 (pace), Morton et al. 2018 and ISSN 2017 (protein), Macnaughton et al. 2016 (after whole-body training), Monash University (FODMAP portions).', 'Bygger på: Mifflin–St Jeor (energi), Iraki m.fl. 2019 (tempo), Morton m.fl. 2018 og ISSN 2017 (protein), Macnaughton m.fl. 2016 (etter helkroppstrening), Monash University (FODMAP-mengder).')}</p>
  </section>`;
}

export function render() {
  const p = plan();
  return `<div class="screen no-tabs">
    <header class="head"><button class="icon-btn surface" data-act="back" aria-label="${tr('Back', 'Tilbake')}">${icon('chevL', 20)}</button>
      <div class="titles grow"><p class="eyebrow">${tr('Your route to bigger muscles', 'Veien din til større muskler')}</p><h1 class="h1" style="font-size:28px">${tr('My route', 'Min vei')}</h1></div></header>
    ${aboutCard(p)}
    ${p.ready ? `${goalCard(p)}${stepCard(p)}${superCard()}${tipsCard()}${routeCard(p)}${expectCard(p)}${proteinCard(p)}` : superCard()}
  </div>`;
}

const num = (el) => parseFloat(String(el.value).replace(',', '.'));

export const actions = {
  back: () => nav.back('today'),
  edit: () => { editing = true; nav.rerender(); },
  doneEdit: () => { editing = false; nav.scrollTo(0); nav.rerender(); },
  sex: (el) => { setGrow((g) => { g.sex = el.dataset.v; }); nav.rerender(); },
  age: (el) => { const v = Math.round(num(el)); if (v >= 14 && v <= 90) { setGrow((g) => { g.age = v; }); nav.rerender(); } },
  cm: (el) => { const v = Math.round(num(el)); if (v >= 120 && v <= 230) { mutate((s) => { s.profile.heightCm = v; }); nav.rerender(); } },
  kg: (el) => { const v = num(el); if (v >= 30 && v <= 250 && v !== latestWeight()?.kg) { addWeight(v); nav.rerender(); } },
  act: (el) => { setGrow((g) => { g.act = el.dataset.v; }); nav.rerender(); },
  pace: (el) => { setGrow((g) => { g.pace = el.dataset.v; }); if (grow().start) routeSync(); nav.rerender(); },
  start: () => {
    startRoute();
    toast(tr('Your route has started. Today and your diary now show your goals.', 'Ruten din er i gang. I dag og dagboka viser nå målene dine.'), 2800);
    nav.rerender();
  },
  stop: () => { stopRoute(); toast(tr('Route stopped. Your goals stay until you change them in Settings.', 'Ruten er stoppet. Målene blir stående til du endrer dem i Innstillinger.'), 2800); nav.rerender(); },
  nudge: (el) => { nudge(Number(el.dataset.v)); routeSync(); toast(tr('Goal adjusted.', 'Målet er justert.')); nav.rerender(); },
  weigh: () => weightSheet(),
  sfCat: (el) => { supCat = el.dataset.v; nav.rerender(); },
  sfAdd: (el) => {
    const sf = SUPER.find((x) => x.id === el.dataset.id);
    if (!sf) return;
    const items = sfItems(sf);
    const log = logItems(dayKey(), items, { title: L(sf.name), source: 'super' });
    lastSf = { key: dayKey(), logId: log?.id, name: L(sf.name), until: Date.now() + 8000 };
    const nn = sfNums(sf);
    toast(tr(`+${nn.kcal} kcal. Every bit counts.`, `+${nn.kcal} kcal. Alt teller.`), 1800);
    nav.rerender();
    setTimeout(() => { if (lastSf && lastSf.until <= Date.now() && location.hash.startsWith('#/grow')) nav.rerender(); }, 8200);
  },
  sfUndo: () => {
    if (!lastSf) return;
    const { key, logId } = lastSf;
    mutate((s) => { const d = s.days[key]; if (d) d.logs = d.logs.filter((l) => l.id !== logId); });
    lastSf = null;
    toast(tr('Undone.', 'Angret.'), 1200);
    nav.rerender();
  },
};

function routeSync() {
  const r = routeNow();
  if (r) mutate((s) => { s.profile.goalKcal = r.cur.kcal; s.profile.goalProtein = r.p.protein; });
}
