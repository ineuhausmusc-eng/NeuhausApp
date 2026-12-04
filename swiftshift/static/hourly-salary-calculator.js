const calculator = document.querySelector('#pay-calculator');
const rate = calculator.querySelector('#calc-rate');
const hours = calculator.querySelector('#calc-hours');
const weeks = calculator.querySelector('#calc-weeks');
const salary = calculator.querySelector('#calc-salary');
const salaryOption = calculator.querySelector('.pay-salary-option');
const result = calculator.querySelector('output');
const annual = result.querySelector('[data-annual]');
const comparison = result.querySelector('[data-comparison]');
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function calculatePay() {
  const paidHours = hours.valueAsNumber * weeks.valueAsNumber;
  const annualCents = Math.round(rate.valueAsNumber * paidHours * 100);
  annual.textContent = dollars.format(annualCents / 100);
  comparison.textContent = '';
  if (!salary.disabled && salary.value !== '') {
    const salaryCents = Math.round(salary.valueAsNumber * 100);
    const difference = annualCents - salaryCents;
    const gap = dollars.format(Math.abs(difference) / 100);
    const matchingRate = dollars.format(salaryCents / 100 / paidHours);
    const comparisonText = difference === 0
      ? 'Both offers have the same annual base pay.'
      : 'The ' + (difference > 0 ? 'hourly' : 'salaried') + ' offer pays ' + gap + ' more a year in base pay.';
    comparison.textContent = comparisonText + ' About ' + matchingRate + ' per hour matches that salary at the hours and weeks entered.';
  }
  result.hidden = false;
}

calculator.addEventListener('submit', event => {
  event.preventDefault();
  calculatePay();
});

calculator.addEventListener('input', () => {
  result.hidden = true;
});

salaryOption.addEventListener('toggle', () => {
  salary.disabled = !salaryOption.open;
  if (calculator.checkValidity()) calculatePay();
});

salary.disabled = !salaryOption.open;
calculator.closest('section').hidden = false;
calculatePay();

const reverseCalculator = document.querySelector('#salary-to-hourly-form');
const reverseResult = reverseCalculator.querySelector('output');
const reverseFields = reverseCalculator.elements;

function calculateHourlyPay() {
  const paidHours = reverseFields.hours.valueAsNumber * reverseFields.weeks.valueAsNumber;
  reverseResult.querySelector('[data-hourly]').textContent = dollars.format(reverseFields.salary.valueAsNumber / paidHours);
  reverseResult.hidden = false;
}

reverseCalculator.addEventListener('submit', event => {
  event.preventDefault();
  calculateHourlyPay();
});
reverseCalculator.addEventListener('input', () => { reverseResult.hidden = true; });
reverseCalculator.hidden = false;
calculateHourlyPay();
