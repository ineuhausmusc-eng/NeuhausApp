// The app's ink loop is decorative. Its poster also serves no-JS and low-data visits.
(() => {
  const background = document.querySelector('.workspace-ink');
  if (!background) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const player = document.createElement('video');
  player.muted = true;
  player.playsInline = true;
  player.loop = true;
  player.poster = '/swiftshift/static/workspace/ink.webp';
  player.preload = 'none';
  background.append(player);

  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'ink-control';
  const key = 'swiftshift-background-motion';
  let preference;
  try { preference = localStorage.getItem(key); } catch {}
  let paused = preference === 'paused' || reducedMotion.matches || navigator.connection?.saveData;
  function render() {
    control.setAttribute('aria-label', paused ? 'Play background motion' : 'Pause background motion');
    control.textContent = control.getAttribute('aria-label');
    control.dataset.paused = String(Boolean(paused));
    document.dispatchEvent(new CustomEvent('swiftshift:background-motion', {detail: !paused}));
    if (paused || document.hidden) {
      player.pause();
      return;
    }
    if (!player.hasAttribute('src')) player.src = '/swiftshift/static/workspace/ink.mp4';
    player.play().catch(error => {
      if (error.name !== 'AbortError') { paused = true; render(); }
    });
  }
  control.addEventListener('click', () => {
    paused = !paused;
    preference = paused ? 'paused' : 'playing';
    try { localStorage.setItem(key, preference); } catch {}
    render();
  });
  reducedMotion.addEventListener('change', () => { paused = reducedMotion.matches || preference === 'paused'; render(); });
  document.addEventListener('visibilitychange', render);
  document.querySelector('footer').append(control);
  render();
})();
