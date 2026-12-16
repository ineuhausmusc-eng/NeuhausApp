import { computeOffer } from './try-compare/calculations.js';

const form = document.querySelector('#commute-cost-form');
const fields = form.elements;
const result = form.querySelector('output');
const label = result.querySelector('[data-label]');
const value = result.querySelector('[data-value]');
const explanation = result.querySelector('[data-explanation]');
const costSummary = result.querySelector('[data-cost]');
const timeSummary = result.querySelector('[data-time]');
const currentGroup = form.querySelector('#current-commute');
const money = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2, trailingZeroDisplay: 'stripIfInteger',
});
const dayCost = result.querySelector('[data-day]');
const monthCost = result.querySelector('[data-month]');
const yearCost = result.querySelector('[data-year]');
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

// Both jobs use the same fields and limits, with independent trip schedules.
const currentInputs = form.querySelector('#new-commute .pay-calculator-fields').cloneNode(true);
for (const input of currentInputs.querySelectorAll('input')) {
  if (['minutes', 'distance', 'dailyFees'].includes(input.name)) input.defaultValue = '0';
  input.name = 'current-' + input.name;
}
currentGroup.append(currentInputs);

function commuteFor(prefix) {
  const read = name => fields.namedItem(prefix + name).valueAsNumber;
  // Commuting weeks already exclude time off. Pay and shift length do not affect trip costs.
  return computeOffer({
    hoursPerWeek: 40,
    shiftsPerWeek: 7,
    paidWeeksPerYear: read('weeks'),
    officeDaysPerWeek: read('days'),
    commuteDistanceMilesOneWay: read('distance'),
    commuteTimeMinutesOneWay: read('minutes'),
    vehicleCostPerMile: read('vehicleCost'),
    parkingCostPerShift: read('dailyFees'),
  });
}

function showResult() {
  currentGroup.hidden = !fields.compareCurrent.checked;
  currentGroup.disabled = !fields.compareCurrent.checked;
  if (!form.matches(':valid')) {
    label.textContent = 'Check your commute details';
    value.textContent = '';
    explanation.textContent = 'Review the inputs below, then select Show my result.';
    costSummary.hidden = true;
    dayCost.textContent = '';
    monthCost.textContent = '';
    yearCost.textContent = '';
    timeSummary.textContent = '';
    return;
  }

  const next = commuteFor('');
  const current = fields.compareCurrent.checked ? commuteFor('current-') : null;
  const newCost = next.annualCommuteCost;
  const oldCost = current?.annualCommuteCost ?? 0;
  if (fields.raise.value === '') {
    label.textContent = 'New job’s annual commute cost';
    value.textContent = money.format(newCost);
    explanation.textContent = current ? 'Current job costs ' + money.format(oldCost) + ' per year.' : '';
  } else {
    // Compare at the same cent precision as the displayed annual costs.
    const balance = (Math.round(fields.raise.valueAsNumber * 100) +
      Math.round(oldCost * 100) - Math.round(newCost * 100)) / 100;
    label.textContent = 'Yearly difference before taxes';
    value.textContent = balance === 0 ? 'Break even' :
      money.format(Math.abs(balance)) + (balance > 0 ? ' ahead' : ' behind');
    explanation.textContent = 'Based on a ' + money.format(fields.raise.valueAsNumber) +
      ' raise and ' + money.format(oldCost) + '/year for your current commute.';
  }

  costSummary.hidden = false;
  dayCost.textContent = next.annualCommuteShifts > 0 ? money.format(newCost / next.annualCommuteShifts) : '—';
  monthCost.textContent = money.format(newCost / 12);
  yearCost.textContent = money.format(newCost);
  timeSummary.textContent = next.annualCommuteShifts > 0
    ? number.format(next.annualCommuteHours) + ' hours and ' + number.format(next.annualCommuteMiles) + ' miles per year'
    : 'No office days scheduled';
}

form.addEventListener('input', showResult);
form.addEventListener('submit', event => {
  event.preventDefault();
  showResult();
  result.focus();
  result.scrollIntoView({ block: 'center' });
});
form.hidden = false;
showResult();
