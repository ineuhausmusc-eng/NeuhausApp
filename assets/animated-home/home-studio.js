(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- App selector (tabs, hash links, hero and story links) ---------- */
  const selector = document.querySelector('.selector');
  const tabList = selector.querySelector('.app-tabs');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const collection = document.getElementById('apps');
  const appFromHash = new Map(panels.map((panel, index) => ['#' + panel.id, index]));
  appFromHash.set('#android-availability', panels.findIndex(panel => panel.querySelector('#android-availability')));
  let activeIndex = -1;

  function select(index, animate = false) {
    if (index === activeIndex || !panels[index]) return;
    activeIndex = index;
    tabs.forEach((tab, position) => {
      const selected = index === position;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[position].hidden = !selected;
    });
    const panel = panels[index];
    panel.querySelector('.app-details details').open = true;
    if (animate && !reduceMotion.matches) {
      for (const element of panel.querySelectorAll('.feature-copy, .app-art')) {
        element.getAnimations().forEach(animation => animation.cancel());
        element.animate(
          [{opacity:.5, transform:'translateY(6px)'}, {opacity:1, transform:'none'}],
          {duration:240, easing:'ease-out'}
        );
      }
    }
  }

  function selectFromHash() {
    const index = appFromHash.get(location.hash);
    if (index === undefined) return;
    select(index);
    collection.scrollIntoView({behavior:'instant'});
  }

  function selectTab(index) {
    select(index, true);
    if (appFromHash.has(location.hash) || location.hash === '#apps') {
      history.replaceState(null, '', '#' + panels[index].id);
    }
  }

  tabs.forEach((tab, index) => {
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', tab.id);
    panels[index].tabIndex = 0;
    tab.addEventListener('click', () => selectTab(index));
  });

  tabList.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const adjacent = (activeIndex + direction + tabs.length) % tabs.length;
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : adjacent;
    selectTab(index);
    tabs[index].focus({preventScroll:true});
  });

  // Hero icons and story links open the matching app in the collection.
  document.querySelectorAll('a[data-select]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const index = Number(link.dataset.select);
      select(index, true);
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      collection.scrollIntoView({behavior: reduceMotion.matches ? 'instant' : 'smooth'});
      tabs[index].focus({preventScroll:true});
    });
  });

  tabList.hidden = false;
  selector.classList.add('enhanced');
  select(0);
  selectFromHash();
  window.addEventListener('hashchange', selectFromHash);

  /* ---------- Hero: rotating outcome line and drifting icons ---------- */
  const hero = document.querySelector('[data-hero]');
  const phrases = [...hero.querySelectorAll('[data-rotator] .phrase')];
  const icons = [...hero.querySelectorAll('.hero-icon')];
  const glows = [...hero.querySelectorAll('.glow')];
  const HOLD = 3500;
  const TRANSITION_MS = 780;
  let cleanupTimer = 0;

  // Split each phrase into letters (kept whole per word so lines never break mid-word).
  phrases.forEach(phrase => {
    const words = phrase.textContent.trim().split(/\s+/);
    phrase.textContent = '';
    let i = 0;
    words.forEach((word, wi) => {
      const w = document.createElement('span');
      w.className = 'w';
      for (const char of word) {
        const c = document.createElement('span');
        c.className = 'ch';
        c.style.setProperty('--i', i++);
        c.textContent = char;
        w.append(c);
      }
      phrase.append(w);
      if (wi < words.length - 1) phrase.append(' ');
    });
  });

  let current = 0;
  let timer = 0;
  let startedAt = 0;
  let remaining = HOLD;
  let running = false;
  let heroVisible = true;

  function markCurrent(index) {
    icons.forEach((el, i) => el.classList.toggle('is-current', i === index));
    glows.forEach((el, i) => el.classList.toggle('is-current', i === index));
  }

  function show(index) {
    const previous = phrases[current];
    if (index === current) return;
    const next = phrases[index];
    previous.classList.remove('is-active', 'is-entering');
    previous.classList.add('is-leaving');
    current = index;
    next.classList.add('is-active', 'is-entering');
    markCurrent(current);
    clearTimeout(cleanupTimer);
    cleanupTimer = setTimeout(settleHeadline, TRANSITION_MS);
  }

  function settleHeadline() {
    phrases.forEach(phrase => phrase.classList.remove('is-entering', 'is-leaving'));
  }

  function schedule(ms) {
    clearTimeout(timer);
    startedAt = performance.now();
    remaining = ms;
    timer = setTimeout(() => {
      show((current + 1) % phrases.length);
      schedule(HOLD);
    }, ms);
  }

  function setRunning(next) {
    if (next === running) return;
    running = next;
    if (running) {
      schedule(remaining);
    } else {
      clearTimeout(timer);
      remaining = Math.max(0, remaining - (performance.now() - startedAt));
      clearTimeout(cleanupTimer);
      settleHeadline();
    }
  }

  function sync() {
    setRunning(!reduceMotion.matches && heroVisible && !document.hidden);
    hero.dataset.motion = running ? 'on' : (reduceMotion.matches ? 'still' : 'paused');
  }

  reduceMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      heroVisible = entries[0].intersectionRatio >= 0.05;
      sync();
    }, {threshold: 0.05}).observe(hero);
  }

  markCurrent(0);
  sync();

  /* ---------- Header state and icon depth on scroll ---------- */
  const header = document.querySelector('.site-header');
  let framePending = false;
  function paintScroll() {
    framePending = false;
    const distance = Math.max(0, window.scrollY);
    header.dataset.scrolled = String(distance > 12);
    const phase = reduceMotion.matches ? 0 : Math.min(1, distance / Math.max(1, hero.offsetHeight));
    hero.style.setProperty('--hs', phase.toFixed(3));
  }
  function requestRender() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(paintScroll);
  }
  window.addEventListener('scroll', requestRender, {passive:true});
  window.addEventListener('resize', requestRender);
  paintScroll();
  /* ---------- SwiftShift’s recorded iPhone sample ---------- */
  const sample = document.querySelector('[data-swift-sample]');
  const replaySample = document.querySelector('[data-swift-replay]');
  let sampleVisible = false;
  let explicitPlayback = false;
  let replayPending = false;
  let playbackStarted = false;

  function syncSample() {
    const automatic = !reduceMotion.matches && !navigator.connection?.saveData;
    sample.loop = automatic;
    if (!sampleVisible || document.hidden || (!automatic && !explicitPlayback)) {
      sample.pause();
      return;
    }
    sample.play().catch(() => {
      // The poster and the Play sample button remain available when autoplay is blocked.
      if (!playbackStarted) replaySample.textContent = 'Play sample';
    });
  }

  function restartSample() {
    if (sample.readyState >= 1) sample.currentTime = 0;
    else replayPending = true;
  }

  replaySample.hidden = false;
  replaySample.addEventListener('click', () => {
    explicitPlayback = true;
    restartSample();
    syncSample();
  });
  sample.addEventListener('loadedmetadata', () => {
    if (!replayPending) return;
    replayPending = false;
    restartSample();
  });
  sample.addEventListener('playing', () => {
    playbackStarted = true;
    replaySample.textContent = 'Replay sample';
  });
  sample.addEventListener('ended', () => { explicitPlayback = false; });
  reduceMotion.addEventListener('change', () => {
    explicitPlayback = false;
    syncSample();
  });
  document.addEventListener('visibilitychange', syncSample);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      sampleVisible = entry.intersectionRatio >= .23;
      syncSample();
    }, {threshold:.23}).observe(sample);
  } else {
    sampleVisible = true;
  }
})();
