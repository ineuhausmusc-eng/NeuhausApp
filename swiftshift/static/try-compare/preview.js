import { computeOffer } from './calculations.js';
import { RibbonRenderer } from './electric.js';
import { WaveDynamics } from './wave-dynamics.js';
import { levels } from './example-levels.js';

const demo = document.querySelector('#compare-preview');
const stage = demo.querySelector('.ss-stage');
const replay = demo.querySelector('.ss-replay');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const base = '/swiftshift/static/try-compare/';
const portraits = '/swiftshift/static/workspace/';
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
function stopIntro() {
  introRun++;
  cancelAnimationFrame(introFrame);
  audio.pause();
  wave?.dispose();
  wave = undefined;
}
function show(kind, contents, focus = true) {
  stopIntro();
  screen = kind;
  stage.innerHTML = '<div class="ss-panel ss-' + kind + '">' + contents + '</div>';
  replay.hidden = kind !== 'home' && kind !== 'results';
  if (focus) {
    const h = stage.querySelector('h2');
    h.tabIndex = -1;
    h.focus({preventScroll:true});
  }
}
function home(focus = true) {
  show('home', `<h2 class="ss-home-title">Compare two jobs</h2>
    <div class="ss-sides"><b>Side</b><small>by</small><b>Side</b></div>
    <div class="ss-portraits">
      <figure><img src="${portraits}a01-architect.webp" alt=""><figcaption>First job</figcaption></figure>
      <figure><img src="${portraits}a09-civil-engineer.webp" alt=""><figcaption>Second job</figcaption></figure>
    </div><button class="ss-primary" data-action="start">Start comparison &nbsp; →</button>
    <button class="ss-plain" data-action="results">${editing ? 'See your results' : 'See example results'}</button>`,focus);
}
function intro(spoken = false) {
  show('intro', `<span class="ss-kicker">AI Compare+ · Dictation example</span>
    <h2>Speak your two offers</h2>
    <canvas aria-hidden="true"></canvas>
    <p class="ss-quote" aria-label="${clips.map(c=>c[1]).join(' ')}">${clips.map(c=>'<span aria-hidden="true">'+c[1]+' </span>').join('')}</p>
    <div class="ss-intro-actions"><button class="ss-plain" data-action="listen">Hear example</button>
    <button class="ss-plain" data-action="skip">Skip to Compare →</button></div>`,spoken);
  const parts = [...stage.querySelectorAll('.ss-quote span')];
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
  listen.onclick = beginSpeech;
  introStart = performance.now();
  if (spoken) beginSpeech();
  function animate(now) {
    const t = playing ? audio.currentTime : (now-introStart)/1000;
    const level = levels[Math.floor(t/.08)] || 0;
    dynamics.update({level}, Math.max(0,t-previousTime));
    previousTime = t;
    wave?.render(dynamics,reduced.matches);
    parts.forEach((el,i)=>el.classList.toggle('spoken', t >= clips[i][0]));
    if (playing && audio.ended) { playing = false; introStart = now - audio.duration*1000; }
    if (t >= 8.25) {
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
  else if (action==='compare' || action==='skip') home();
  else if (action==='replay') intro(true);
  else if (action==='results') results();
  else if (action==='back') {if(step>0){step--;editor();}else if(editing) results();else home();}
});
home(false);
if (!reduced.matches) {
  const observer = new IntersectionObserver(entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    observer.disconnect();
    if(screen==='home' && !demo.contains(document.activeElement)) intro();
  },{threshold:.45});
  observer.observe(demo);
}
