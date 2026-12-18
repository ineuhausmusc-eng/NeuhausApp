(() => {
  const strip = document.querySelector('#ss-shots');
  const controls = document.querySelector('.ss-gallery-controls');
  const [prev, next] = controls.querySelectorAll('button');
  const count = controls.querySelector('span');
  const shots = [...strip.children];
  const narrow = matchMedia('(max-width: 760px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = () => narrow.matches ? 1 : 3;
  const step = () => shots[1].offsetLeft - shots[0].offsetLeft;
  const limit = () => shots.length - visible();
  const position = () => Math.max(0, Math.min(limit(), Math.round(strip.scrollLeft / step())));

  function update() {
    const first = position();
    const range = visible() === 1 ? first + 1 : (first + 1) + '–' + (first + visible());
    const label = range + ' of ' + shots.length;
    if (label !== count.textContent) count.textContent = label;
    prev.disabled = first === 0;
    next.disabled = first === limit();
  }

  function advance(delta) {
    strip.scrollTo({
      left: (position() + delta) * step(),
      behavior: reduced.matches ? 'instant' : 'smooth'
    });
  }
  controls.hidden = false;
  for (const button of [prev, next]) {
    button.addEventListener('click', () => advance(Number(button.dataset.step)));
  }
  strip.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();

  // Plain links still open the large screenshots without dialog support.
  const zoom = document.querySelector('.ss-zoom');
  if (!zoom.showModal) return;
  const full = zoom.querySelector('img');
  strip.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    full.alt = link.querySelector('img').alt;
    full.src = link.href;
    zoom.showModal();
    zoom.scrollTop = 0;
  });
  zoom.addEventListener('click', event => {
    if (event.target === zoom || event.target === full) zoom.close();
  });
})();
