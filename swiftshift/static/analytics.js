(() => {
  const { page, preview, measurementId } = document.currentScript.dataset;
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

  if (!measurementId || location.origin !== 'https://neuhausapps.com') return;

  const storageKey = 'swiftshift-analytics-consent';
  const disableKey = `ga-disable-${measurementId}`;
  const panel = document.getElementById('analytics-choice');
  const settings = document.getElementById('analytics-settings');
  let choice;
  let started = false;
  let openedFromSettings = false;

  try {
    choice = localStorage.getItem(storageKey);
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
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.append(script);
  }

  settings.hidden = false;
  panel.hidden = choice === 'granted' || choice === 'denied';
  if (choice === 'granted') startAnalytics();

  settings.addEventListener('click', () => {
    openedFromSettings = true;
    panel.hidden = false;
    panel.querySelector('button').focus();
  });

  for (const button of panel.querySelectorAll('[data-analytics-choice]')) {
    button.addEventListener('click', () => {
      choice = button.dataset.analyticsChoice;
      try {
        localStorage.setItem(storageKey, choice);
      } catch {
        // Falling back to the current page's choice avoids a storage dependency.
      }
      panel.hidden = true;
      if (openedFromSettings) settings.focus();
      if (choice === 'granted') {
        startAnalytics();
      } else if (started) {
        window[disableKey] = true;
        gtag('consent', 'update', { analytics_storage: 'denied' });
      }
    });
  }

  watchStoreLinks((parameters) => {
    if (choice === 'granted') {
      gtag('event', eventName, { ...parameters, send_to: measurementId });
    }
  });
})();
