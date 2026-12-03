// Browser build of ShiftValue/src/lib/calculations.ts.
import { CURRENT_SCHEMA_VERSION, DEFAULT_OVERTIME_MULTIPLIER, DEFAULT_PAID_WEEKS_PER_YEAR, DEFAULT_VEHICLE_COST_PER_MILE } from './calc-defaults.js';
function num(value, fallback = 0) {
    return value ?? fallback;
}
/**
 * Pure, single-offer calculation. See plan §5/§6 for the derivation and
 * worked examples -- summarized here:
 *
 * Scheduled paid hours already include PTO. Remove PTO to estimate working
 * weeks, which determine commutes and the hours eligible for overtime and
 * shift premiums. Overtime hours are extra hours outside of the base schedule.
 */
export function computeOffer(offer) {
    const hoursPerWeek = num(offer.hoursPerWeek);
    const paidWeeksPerYear = num(offer.paidWeeksPerYear, DEFAULT_PAID_WEEKS_PER_YEAR);
    const shiftsPerWeek = num(offer.shiftsPerWeek);
    const ptoHoursPerYear = num(offer.ptoHoursPerYear);
    const hourlyRate = num(offer.hourlyRate);
    const annualSalary = num(offer.annualSalary);
    const vehicleCostPerMile = offer.vehicleCostPerMile ?? DEFAULT_VEHICLE_COST_PER_MILE;
    const commuteDistanceMilesOneWay = num(offer.commuteDistanceMilesOneWay);
    const commuteTimeMinutesOneWay = num(offer.commuteTimeMinutesOneWay);
    const parkingCostPerShift = num(offer.parkingCostPerShift);
    const tollCostPerShift = num(offer.tollCostPerShift);
    // -- Compensation and PTO --
    const annualScheduledPaidHours = hoursPerWeek * paidWeeksPerYear;
    const scheduledWorkedHours = Math.max(0, annualScheduledPaidHours - ptoHoursPerYear);
    const workingWeeks = hoursPerWeek > 0 ? scheduledWorkedHours / hoursPerWeek : 0;
    const isSalary = offer.compensationType === 'salary';
    const annualBaseCompensation = isSalary ? annualSalary : hourlyRate * annualScheduledPaidHours;
    const annualOvertimeHours = isSalary ? 0 : num(offer.overtimeHoursPerWeek) * workingWeeks;
    const overtimeMultiplier = num(offer.overtimeMultiplier, DEFAULT_OVERTIME_MULTIPLIER);
    const annualOvertimePay = annualOvertimeHours * hourlyRate * overtimeMultiplier;
    const annualShiftPremium = isSalary ? 0 : num(offer.shiftPremiumHoursPerWeek) * workingWeeks * num(offer.shiftPremiumPerHour);
    const annualBonus = num(offer.annualBonus);
    const annualVariablePay = annualOvertimePay + annualShiftPremium + annualBonus;
    const signOnBonus = num(offer.signOnBonus);
    const annualRetirementContribution = num(offer.annualRetirementContribution);
    const annualHealthPremium = num(offer.healthPremiumPerMonth) * 12;
    const annualOtherWorkCosts = num(offer.annualOtherWorkCosts);
    const annualWorkedHours = scheduledWorkedHours + annualOvertimeHours;
    const ptoValueBasis = isSalary
        ? 'salary-prorated'
        : 'hourly-rate';
    // Always informational -- already included in annualBaseCompensation
    // above, never added a second time.
    const annualPtoValue = isSalary
        ? annualScheduledPaidHours > 0
            ? (annualSalary / annualScheduledPaidHours) * ptoHoursPerYear
            : 0
        : hourlyRate * ptoHoursPerYear;
    // -- Commute, adjusted for PTO --
    const averageShiftHours = shiftsPerWeek > 0 ? hoursPerWeek / shiftsPerWeek : 0;
    const annualScheduledShifts = shiftsPerWeek * paidWeeksPerYear;
    const estimatedPtoShifts = averageShiftHours > 0 ? ptoHoursPerYear / averageShiftHours : 0;
    const officeDaysPerWeek = Math.min(num(offer.officeDaysPerWeek, shiftsPerWeek), shiftsPerWeek);
    const annualCommuteShifts = offer.officeDaysPerWeek == null
        ? Math.max(0, annualScheduledShifts - estimatedPtoShifts)
        : officeDaysPerWeek * workingWeeks;
    const annualCommuteMiles = commuteDistanceMilesOneWay * 2 * annualCommuteShifts;
    const annualCommuteCost = annualCommuteMiles * vehicleCostPerMile +
        parkingCostPerShift * annualCommuteShifts +
        tollCostPerShift * annualCommuteShifts;
    const annualCommuteHours = (commuteTimeMinutesOneWay * 2 * annualCommuteShifts) / 60;
    // -- Net value --
    const netEstimatedAnnualValue = annualBaseCompensation + annualVariablePay + annualRetirementContribution
        - annualCommuteCost - annualHealthPremium - annualOtherWorkCosts;
    const firstYearEstimatedAnnualValue = netEstimatedAnnualValue + signOnBonus;
    // Divide-by-zero safe: never Infinity/NaN, never a silently misleading 0.
    const totalTimeHours = annualWorkedHours + annualCommuteHours;
    const effectiveHourlyValue = totalTimeHours > 0 ? netEstimatedAnnualValue / totalTimeHours : null;
    const assumptionsUsed = [
        {
            label: 'Vehicle cost per mile',
            value: `$${vehicleCostPerMile.toFixed(2)}`,
            isUserProvided: vehicleCostPerMile !== DEFAULT_VEHICLE_COST_PER_MILE,
        },
        {
            label: 'Paid weeks per year',
            value: String(paidWeeksPerYear),
            isUserProvided: offer.paidWeeksPerYear != null,
        },
        {
            label: 'On-site days per week',
            value: String(officeDaysPerWeek),
            isUserProvided: offer.officeDaysPerWeek != null,
        },
    ];
    if (annualOvertimeHours > 0) {
        assumptionsUsed.push({
            label: 'Overtime pay multiplier',
            value: `${overtimeMultiplier}×`,
            isUserProvided: offer.overtimeMultiplier != null,
        });
    }
    return {
        offerId: offer.id,
        annualScheduledPaidHours,
        annualWorkedHours,
        annualBaseCompensation,
        annualOvertimeHours,
        annualOvertimePay,
        annualShiftPremium,
        annualBonus,
        annualVariablePay,
        signOnBonus,
        annualHealthPremium,
        annualRetirementContribution,
        annualOtherWorkCosts,
        annualPtoValue,
        ptoValueBasis,
        averageShiftHours,
        annualScheduledShifts,
        estimatedPtoShifts,
        officeDaysPerWeek,
        annualCommuteShifts,
        annualCommuteMiles,
        annualCommuteCost,
        annualCommuteHours,
        netEstimatedAnnualValue,
        firstYearEstimatedAnnualValue,
        effectiveHourlyValue,
        assumptionsUsed,
    };
}
export function annualValueDifference(a, b) {
    const difference = b - a;
    // For close offers, compare the same cent amounts the results show.
    if (Math.abs(difference) < 1)
        return (Math.round(b * 100) - Math.round(a * 100)) / 100;
    return difference;
}
export function compareOffers(offerA, offerB) {
    const a = computeOffer(offerA);
    const b = computeOffer(offerB);
    const annualDifference = annualValueDifference(a.netEstimatedAnnualValue, b.netEstimatedAnnualValue);
    const higherValueOfferId = annualDifference > 0 ? 'B' : annualDifference < 0 ? 'A' : 'equal';
    return {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        offerA: a,
        offerB: b,
        annualDifference,
        higherValueOfferId,
    };
}
