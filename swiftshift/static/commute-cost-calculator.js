import { computeOffer } from './try-compare/calculations.js';

const form = document.querySelector('#commute-cost-form');
const fields = form.elements;
const result = form.querySelector('output');
const amount = result.querySelector('[data-cost]');
const details = result.querySelector('[data-time]');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

function showCommuteCost() {
  // Commuting weeks already exclude PTO. The wage and schedule hours do not affect trip costs.
  const commute = computeOffer({
    id: 'commute-estimate',
    hoursPerWeek: 40,
    shiftsPerWeek: 7,
    paidWeeksPerYear: fields.weeks.valueAsNumber,
    officeDaysPerWeek: fields.days.valueAsNumber,
    commuteDistanceMilesOneWay: fields.distance.valueAsNumber,
    commuteTimeMinutesOneWay: fields.minutes.valueAsNumber,
    vehicleCostPerMile: fields.vehicleCost.valueAsNumber,
    parkingCostPerShift: fields.dailyFees.valueAsNumber,
  });
  amount.textContent = money.format(commute.annualCommuteCost);
  details.textContent = number.format(commute.annualCommuteHours) + ' hours and ' +
    number.format(commute.annualCommuteMiles) + ' miles on the road per year';
  result.hidden = false;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  showCommuteCost();
});
form.addEventListener('input', () => { result.hidden = true; });
form.hidden = false;
showCommuteCost();
