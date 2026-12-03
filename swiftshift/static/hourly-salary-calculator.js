const calculator = document.querySelector('#pay-calculator');
const [rate, hours, weeks, salary] = calculator.querySelectorAll('input');
const result = calculator.querySelector('output');
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function comparePay() {
  const paidHours = hours.valueAsNumber * weeks.valueAsNumber;
  const hourlyAnnualCents = Math.round(rate.valueAsNumber * paidHours * 100);
  const salaryCents = Math.round(salary.valueAsNumber * 100);
  const difference = hourlyAnnualCents - salaryCents;
  const annualHourlyPay = dollars.format(hourlyAnnualCents / 100);
  const gap = dollars.format(Math.abs(difference) / 100);
  const matchingRate = dollars.format(salaryCents / 100 / paidHours);

  let comparison = 'Both offers have the same annual base pay.';
  if (difference > 0) {
    comparison = `The hourly offer pays ${gap} more a year in base pay.`;
  } else if (difference < 0) {
    comparison = `The salaried offer pays ${gap} more a year in base pay.`;
  }

  result.textContent = `The hourly offer comes to ${annualHourlyPay} a year. ${comparison} At these paid hours and weeks, about ${matchingRate} per hour matches the salary.`;
}

calculator.addEventListener('submit', (event) => {
  event.preventDefault();
  comparePay();
});

calculator.addEventListener('input', () => {
  result.textContent = '';
});

calculator.closest('section').hidden = false;
comparePay();
