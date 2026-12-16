(() => {
  const { preview } = document.currentScript.dataset;
  const page = location.pathname;
  const measurementId = 'G-1LRP7202XN';
  const eventName = 'app_store_click';

  function watchStoreLinks(report) {
    function track(event) {
      if (event.type === 'auxclick' && event.button !== 1) return;
      const link = event.target.closest('a[data-app-store]');
      if (link && !event.defaultPrevented) {
        report({ page_path: page, link_placement: link.dataset.appStore });
      }
    }

    document.addEventListener('click', track);
    document.addEventListener('auxclick', track);
  }

  if (preview === 'true') {
    const output = document.getElementById('analytics-preview');
    let clicks = 0;
    for (const link of document.querySelectorAll('a[data-app-store]')) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
    watchStoreLinks(({ link_placement }) => {
      clicks += 1;
      output.textContent = `Test clicks on this page: ${clicks}. Last button: ${link_placement}.`;
    });
    return;
  }

  if (location.origin !== 'https://neuhausapps.com' || !page.startsWith('/swiftshift/')) return;

  const storageKey = 'swiftshift-analytics-consent';
  const calculatorKey = 'swiftshift-calculator-consent';
  const disableKey = `ga-disable-${measurementId}`;
  const panel = document.createElement('section');
  panel.id = 'analytics-choice';
  panel.className = 'analytics-choice';
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'analytics-choice-title');
  panel.innerHTML = `
    <h2 id="analytics-choice-title">Optional website analytics</h2>
    <p>Help us count visits, calculator uses and App Store clicks. Your numbers stay here. <a href="/swiftshift/support/#website-analytics">Privacy details</a></p>
    <div class="analytics-actions">
      <button type="button" data-analytics-choice="denied">Decline</button>
      <button type="button" data-analytics-choice="granted">Allow analytics</button>
    </div>`;
  document.body.append(panel);

  function reserveNoticeSpace() {
    document.body.style.setProperty('--analytics-notice-space',
      panel.hidden ? '0px' : `${panel.getBoundingClientRect().height + 32}px`);
  }
  new ResizeObserver(reserveNoticeSpace).observe(panel);

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.id = 'analytics-settings';
  settings.textContent = 'Analytics settings';
  const footer = document.querySelector('.site-footer .wrap') || document.querySelector('footer');
  footer.append(settings);
  let choice;
  let calculatorAllowed = false;
  let started = false;
  let openedFromSettings = false;

  try {
    choice = localStorage.getItem(storageKey);
    // Keep earlier grants limited to page views and store clicks.
    calculatorAllowed = choice === 'granted' && localStorage.getItem(calculatorKey) === 'granted';
  } catch {
    // The choice can still apply for this page when browser storage is blocked.
  }

  function gtag() {
    window.dataLayer.push(arguments);
  }

  function startAnalytics() {
    window[disableKey] = false;
    if (started) {
      gtag('consent', 'update', { analytics_storage: 'granted' });
      return;
    }
    started = true;
    window.dataLayer = window.dataLayer || [];
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    gtag('js', new Date());
    gtag('config', measurementId, {
      send_page_view: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.append(script);
  }

  panel.hidden = choice === 'granted' || choice === 'denied';
  reserveNoticeSpace();
  if (choice === 'granted') startAnalytics();

  settings.addEventListener('click', () => {
    openedFromSettings = true;
    panel.hidden = false;
    reserveNoticeSpace();
    panel.querySelector('button').focus();
  });

  for (const button of panel.querySelectorAll('[data-analytics-choice]')) {
    button.addEventListener('click', () => {
      choice = button.dataset.analyticsChoice;
      calculatorAllowed = choice === 'granted';
      try {
        localStorage.setItem(storageKey, choice);
        localStorage.setItem(calculatorKey, choice);
      } catch {
        // Falling back to the current page's choice avoids a storage dependency.
      }
      panel.hidden = true;
      reserveNoticeSpace();
      if (openedFromSettings) settings.focus();
      if (choice === 'granted') {
        startAnalytics();
      } else if (started) {
        window[disableKey] = true;
        gtag('consent', 'update', { analytics_storage: 'denied' });
      }
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key === calculatorKey && event.newValue !== 'granted') calculatorAllowed = false;
    if (event.key !== null && event.key !== storageKey) return;
    if (event.newValue === 'granted') return;
    calculatorAllowed = false;
    choice = event.newValue;
    window[disableKey] = true;
    if (started) gtag('consent', 'update', { analytics_storage: 'denied' });
  });

  const calculators = new Map([
    ['pay-calculator', 'hourly_to_salary'],
    ['salary-to-hourly-form', 'salary_to_hourly'],
    ['commute-cost-form', 'commute_cost'],
  ]);
  // Only count explicit valid submissions handled by the calculators. The
  // initial example and the live previews on input never fire this event.
  document.addEventListener('submit', (event) => {
    if (!calculatorAllowed || choice !== 'granted' || !event.isTrusted || !event.defaultPrevented) return;
    const form = event.target;
    const type = calculators.get(form.id);
    if (!type || !form.matches(':valid') || !form.querySelector('output:not([hidden])')) return;
    gtag('event', 'calculator_complete', {
      calculator_type: type, page_path: page, send_to: measurementId,
    });
  });

  watchStoreLinks((parameters) => {
    if (choice === 'granted') {
      gtag('event', eventName, { ...parameters, send_to: measurementId });
    }
  });
})();
