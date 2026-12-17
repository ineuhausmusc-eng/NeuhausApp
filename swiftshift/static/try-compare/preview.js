import { nextPortraitPair } from './portraits.js';
import { computeOffer } from './calculations.js';
import { RibbonRenderer } from './electric.js';
import { WaveDynamics } from './wave-dynamics.js';
import { levels } from './example-levels.js';

const demo = document.querySelector('#compare-preview, [data-dictation-only]');
const dictationOnly = demo.hasAttribute('data-dictation-only');
const headingTag = dictationOnly ? 'h4' : 'h2';
const stage = demo.querySelector('.ss-stage');
const replay = dictationOnly ? document.querySelector('[data-action="replay-visual"]') : demo.querySelector('.ss-replay');
const idlePanel = dictationOnly ? stage.firstElementChild.outerHTML : '';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => !reduced.matches && !navigator.connection?.saveData;
const base = '/swiftshift/static/try-compare/';
const pair = dictationOnly ? [] : nextPortraitPair();
const film = demo.querySelector('.ss-workspace-film');
const light = demo.querySelector('.ss-listening-light');
const lightContext = light.getContext('2d');
const lightAtlas = new Image();
let visible = false;
let motionEnabled = document.querySelector('.ink-control')?.dataset.paused !== 'true';
let lastLightFrame = -1;
function syncMotion() {
  const active = visible && motionEnabled && canAnimate() && !document.hidden;
  demo.classList.toggle('ss-still', !active);
  if (!film) return;
  if (active && screen !== 'intro') {
    if (!film.hasAttribute('src')) film.src = '/swiftshift/static/workspace/ink.mp4';
    film.play().catch(()=>{ /* The workspace poster stays visible if playback is blocked. */ });
  } else film.pause();
}
document.addEventListener('swiftshift:background-motion', event=>{
  motionEnabled = event.detail;
  syncMotion();
});
document.addEventListener('visibilitychange', syncMotion);
reduced.addEventListener('change', syncMotion);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry])=>{
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(demo);
} else {
  visible = true;
}
function renderLight(seconds, still) {
  if (!lightContext || !lightAtlas.naturalWidth) return;
  // The app's listening-edge atlas starts with an entrance, then loops frames 292–447.
  const elapsed = Math.floor(Math.max(0, seconds) * 60);
  const frame = still ? 292 : elapsed < 448 ? elapsed : 292 + (elapsed - 448) % 156;
  if (lastLightFrame === frame) return;
  lightContext.drawImage(lightAtlas, (frame % 22) * 78, Math.floor(frame / 22) * 169, 78, 169, 0, 0, 78, 169);
  lastLightFrame = frame;
}
const money = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0});
const hourly = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
const common = { hoursPerWeek:40, shiftsPerWeek:5, paidWeeksPerYear:52, ptoHoursPerYear:80 };
const offers = [
  { ...common, id:'a', compensationType:'hourly', hourlyRate:32, annualSalary:66560, officeDaysPerWeek:0, commuteTimeMinutesOneWay:0, parkingCostPerShift:0 },
  { ...common, id:'b', compensationType:'salary', annualSalary:70000, hourlyRate:33.65, officeDaysPerWeek:3, commuteTimeMinutesOneWay:30, parkingCostPerShift:12 }
];
const jobNames = ['First job','Second job'];
const titles = ['Pay','Schedule & time off','Commute'];
const illustrations = ['portfolio-dark.jpg','time-dark.jpg','commute-dark.jpg'];
let screen = 'home', step = 0, editing = false, introFrame = 0, wave, introStart = 0, introRun = 0;
const audio = new Audio(base + 'example.m4a');
audio.preload = 'none';
const clips = [
  [0, 'Compare'], [.34, '$32 an hour'], [1.88, 'from home'], [2.54, 'with $70,000 a year,'],
  [4.10, 'three office days,'], [5.15, 'and $12 a day'], [6.68, 'for parking.']
];
let cleanupWords;
function stopIntro() {
  cleanupWords?.();
  cleanupWords = undefined;
  introRun++;
  cancelAnimationFrame(introFrame);
  audio.pause();
  wave?.dispose();
  wave = undefined;
}
function show(kind, contents, focus = true) {
  stopIntro();
  screen = kind;
  light.hidden = kind !== 'intro';
  syncMotion();
  stage.innerHTML = '<div class="ss-panel ss-' + kind + '">' + contents + '</div>';
  replay.hidden = !dictationOnly && kind !== 'home' && kind !== 'results';
  if (focus) {
    const h = stage.querySelector(headingTag);
    h.tabIndex = -1;
    h.focus({preventScroll:true});
  }
}
function home(focus = true) {
  const cards = pair.map(({file, accent, shade}, i)=>
    `<figure style="--accent:${accent};--shade:${shade}"><img src="${base}portraits/${file}.webp" width="450" height="675" alt=""><figcaption>${jobNames[i]}</figcaption></figure>`
  ).join('');
  show('home', `<h2 class="ss-home-title">Compare two jobs</h2>
    <div class="ss-sides"><b style="--accent:${pair[0].accent}">Side</b><small>by</small><b style="--accent:${pair[1].accent}">Side</b></div>
    <div class="ss-portraits">${cards}</div><button class="ss-primary" data-action="start">Start comparison &nbsp; →</button>
    <button class="ss-plain" data-action="results">${editing ? 'See your results' : 'See example results'}</button>`,focus);
}
function intro(spoken = false, focus = spoken) {
  if (dictationOnly) replay.textContent = 'Replay animation';
  if (!lightAtlas.src) lightAtlas.src = base + 'dictation-edge.webp';
  const cues = clips.flatMap(([start, phrase], index)=>{
    const words = phrase.split(' ');
    const end = clips[index+1]?.[0] ?? 7.32;
    return words.map((text,i)=>({text, time:start+(end-start)*i/words.length}));
  });
  show('intro', `<span class="ss-kicker">AI Compare+ · Dictation example</span>
    <${headingTag}>Speak your two offers</${headingTag}>
    <p class="ss-quote" aria-label="${clips.map(c=>c[1]).join(' ')}">${cues.map(c=>'<span class="ss-word" aria-hidden="true"><i>'+c.text+'</i></span>').join(' ')}</p>
    <canvas aria-hidden="true"></canvas>
    <div class="ss-intro-actions"><button class="ss-plain" data-action="listen">Hear example</button>
    <button class="ss-plain" data-action="skip">${dictationOnly ? "Stop animation" : "Skip to Compare →"}</button></div>`,focus);
  lastLightFrame = -1;
  const quote = stage.querySelector('.ss-quote');
  const parts = [...quote.children];
  // Sample one continuous color gradient across the transcript, including line wraps.
  function alignWords() {
    quote.style.setProperty('--line-width', quote.clientWidth+'px');
    parts.forEach(word=>word.style.setProperty('--ink-x', -word.offsetLeft+'px'));
  }
  const wordLayout = new ResizeObserver(alignWords);
  wordLayout.observe(quote);
  alignWords();
  document.fonts.ready.then(()=>{ if (quote.isConnected) alignWords(); });
  cleanupWords = ()=>wordLayout.disconnect();
  const listen = stage.querySelector('[data-action="listen"]');
  const session = introRun;
  const canvas = stage.querySelector('canvas');
  try { wave = new RibbonRenderer(canvas,true,{minResolution:.5,maxResolution:1}); } catch { canvas.hidden = true; }
  const dynamics = new WaveDynamics();
  let previousTime = 0;
  let playing = false;
  function beginSpeech() {
    introStart = performance.now();
    audio.currentTime = 0;
    audio.play().then(()=>{
      if (session !== introRun) return;
      playing = true;
      listen.hidden = true;
    }).catch(()=>{ if (session === introRun) listen.textContent = 'Try sound again'; });
  }
  listen.onclick = ()=>intro(true);
  introStart = performance.now();
  if (spoken) beginSpeech();
  function animate(now) {
    const t = playing ? audio.currentTime : (now-introStart)/1000;
    const level = levels[Math.floor(t/.08)] || 0;
    dynamics.update({level}, Math.max(0,t-previousTime));
    previousTime = t;
    const still = demo.classList.contains('ss-still');
    if (visible && !document.hidden) {
      renderLight(t, still);
      wave?.render(dynamics, still);
    }
    parts.forEach((word,i)=>word.classList.toggle('spoken', reduced.matches || t >= cues[i].time));
    if (playing && audio.ended) { playing = false; introStart = now - audio.duration*1000; }
    if (t >= 8.25) {
      if (dictationOnly) {
        listen.hidden = false;
        // Keep the completed transcript in view on the homepage.
        return;
      }
      const focused = stage.contains(document.activeElement);
      const panel = stage.firstElementChild;
      if (reduced.matches || !panel.animate) return home(focused);
      panel.animate([{opacity:1},{opacity:0}],{duration:270,fill:'forwards'}).finished.then(()=>{
        if (session === introRun) home(focused);
      });
      return;
    }
    introFrame = requestAnimationFrame(animate);
  }
  introFrame = requestAnimationFrame(animate);
}
function field(offer, name, label, min, max, increment = 1) {
  return `<label>${label}<input required type="number" inputmode="${increment<1?'decimal':'numeric'}" name="${name}" value="${offer[name]}" min="${min}" max="${max}" step="${increment}"></label>`;
}
function payFields(o) {
  const salary = o.compensationType === 'salary';
  return `<label>Pay type<select name="compensationType"><option value="hourly" ${salary?'':'selected'}>Hourly</option><option value="salary" ${salary?'selected':''}>Salary</option></select></label>
    <div class="ss-rate">${salary ? field(o,'annualSalary','Annual salary ($)',1,10000000,.01) : field(o,'hourlyRate','Hourly rate ($)',1,1000,.01)}</div>`;
}
function editor(focus = true) {
  const j = Math.floor(step/3), part = step%3, o = offers[j];
  let inputs;
  if (part === 0) inputs = payFields(o);
  if (part === 1) inputs = field(o,'hoursPerWeek','Hours per week',1,168,.25)
    + field(o,'paidWeeksPerYear','Paid weeks per year',1,52)
    + field(o,'ptoHoursPerYear','Paid time off (hours/year)',0,o.hoursPerWeek*o.paidWeeksPerYear,.25);
  if (part === 2) inputs = field(o,'officeDaysPerWeek','Office days per week',0,5)
    + field(o,'commuteTimeMinutesOneWay','Minutes each way',0,360)
    + field(o,'parkingCostPerShift','Daily parking ($)',0,500,.01);
  show('step',`<form><header><img class="ss-step-image" src="${base+illustrations[part]}" alt="">
    <span class="ss-kicker">${jobNames[j]} · ${step+1} of 6</span><h2>${titles[part]}</h2></header>
    <div class="ss-fields">${inputs}</div><div class="ss-controls"><button type="button" class="ss-plain" data-action="back">Back</button>
    <button class="ss-primary" type="submit">${step===5?'Compare offers':'Continue'} →</button></div></form>`,focus);
  const form = stage.querySelector('form');
  if (part===0) form.elements.compensationType.onchange = e=>{
    const oldRate = form.querySelector('.ss-rate input');
    if (oldRate.validity.valid) o[oldRate.name] = oldRate.valueAsNumber;
    o.compensationType = e.target.value;
    form.querySelector('.ss-rate').innerHTML = o.compensationType==='salary' ? field(o,'annualSalary','Annual salary ($)',1,10000000,.01) : field(o,'hourlyRate','Hourly rate ($)',1,1000,.01);
  };
  if (part===1) form.oninput = ()=>{
    form.elements.ptoHoursPerYear.max = form.elements.hoursPerWeek.valueAsNumber * form.elements.paidWeeksPerYear.valueAsNumber || 0;
  };
  form.onsubmit = e=>{
    e.preventDefault();
    for (const input of form.querySelectorAll('input')) o[input.name] = input.valueAsNumber;
    if (step === 5) { editing = true; results(); }
    else { step++; editor(); }
  };
}
function results() {
  const [a,b] = offers.map(computeOffer);
  const diff = Math.round((b.netEstimatedAnnualValue-a.netEstimatedAnnualValue)*100)/100;
  const winner = diff > 0 ? 'Second job' : 'First job';
  const row = (l,a,b)=>`<div class="ss-result-row"><dt>${l}</dt><dd>${a}</dd><dd>${b}</dd></div>`;
  const values = (key,formatter)=>[a,b].map(r=>r[key]==null?'—':formatter.format(r[key]));
  show('results',`<span class="ss-kicker">Comparison results</span><h2>${diff ? winner+' leads by '+(Math.abs(diff)<1?hourly:money).format(Math.abs(diff))+' a year' : 'Equal annual value'}</h2>
    <dl>${row('Before tax','First job','Second job')}${row('Gross pay',...values('annualBaseCompensation',money))}
    ${row('Parking',...values('annualCommuteCost',money))}${row('Annual value',...values('netEstimatedAnnualValue',money))}
    ${row('Value per hour',...values('effectiveHourlyValue',hourly))}</dl>
    <p class="ss-result-note">Hourly value counts time at work and on the road. Paid time off reduces trips and hours worked.</p>
    <div class="ss-controls"><button class="ss-primary" data-action="start">Edit the offers →</button></div>`);
}
demo.addEventListener('click',e=>{
  const action = e.target.closest('button')?.dataset.action;
  if (action==='start' || (action==='compare' && screen==='home')) {step=0;editor();}
  else if (action==='skip' && dictationOnly) {
    stopIntro();
    screen = 'home';
    light.hidden = true;
    stage.innerHTML = idlePanel;
    replay.focus();
  }
  else if (action==='compare' || action==='skip') home();
  else if (action==='replay') intro(true);
  else if (action==='results') results();
  else if (action==='back') {if(step>0){step--;editor();}else if(editing) results();else home();}
});
if (dictationOnly) {
  replay.hidden = false;
  replay.addEventListener('click', ()=>{
    intro(false, true);
    demo.scrollIntoView({block:'center', behavior:reduced.matches ? 'instant' : 'smooth'});
  });
} else {
  home(false);
}
if (canAnimate() && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    observer.disconnect();
    if(canAnimate() && screen==='home' && !demo.contains(document.activeElement)) intro();
  },{threshold:.45});
  observer.observe(demo);
}
