// No storage or network requests. Everything stays in the current page.
(() => {
  const checklist = document.querySelector('.polish-checklist');
  if (checklist) {
    const boxes = [...checklist.querySelectorAll('input')];
    const update = () => {
      document.querySelector('.tally').textContent =
        boxes.filter(box => box.checked).length + ' of ' + boxes.length + ' checked';
    };
    checklist.addEventListener('change', update);
    window.addEventListener('pageshow', update);
    update();
  }
  const printButton = document.querySelector('.print-page');
  if (printButton) {
    printButton.hidden = false;
    printButton.addEventListener('click', () => window.print());
  }
  const plan = document.querySelector('.plan');
  if (plan) {
    const count = plan.querySelector('#orders');
    const night = plan.querySelector('#evening');
    const meal = plan.querySelector('#meal');
    const backup = plan.querySelector('#backup');
    const output = plan.querySelector('output');
    const update = () => {
      const n = count.valueAsNumber;
      if (!count.validity.valid || !Number.isSafeInteger(n) || n < 0) {
        output.textContent = 'Enter a whole number of orders, starting at zero.';
        return;
      }
      const goal = Math.max(0, n - 1);
      output.textContent = 'Next week · ' + goal + (goal === 1 ? ' order' : ' orders') +
        ' · ' + night.value + ' dinner — ' + (meal.value.trim() || 'choose a meal you have on hand') +
        (backup.value.trim() ? ' · Fallback — ' + backup.value.trim() : '');
    };
    let timer;
    plan.addEventListener('input', event => {
      clearTimeout(timer);
      if (event.target.type === 'text') timer = setTimeout(update, 500);
      else update();
    });
    plan.addEventListener('change', update);
    window.addEventListener('pageshow', update);
    update();
  }
})();
