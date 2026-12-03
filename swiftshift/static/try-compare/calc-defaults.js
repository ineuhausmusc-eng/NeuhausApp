// Browser build of ShiftValue/src/lib/calc-defaults.ts.
export const CURRENT_SCHEMA_VERSION = 1;
// Fuel + wear estimate only — not the IRS business rate, not full ownership
// cost (no depreciation/insurance). Always user-editable.
export const DEFAULT_VEHICLE_COST_PER_MILE = 0.25;
// Input ceiling for the Vehicle cost per mile field -- an editable estimate,
// not a real-world rate limit, but implausible values above this are almost
// always a typo (e.g. "4.99" fat-fingered as "49.9") and would otherwise
// silently distort the commute cost comparison.
export const MAX_VEHICLE_COST_PER_MILE = 4.99;
// Represents the whole paid year, PTO included. Editable down for seasonal
// work, unpaid leave, or expected unpaid time.
export const DEFAULT_PAID_WEEKS_PER_YEAR = 52;
export const DEFAULT_OVERTIME_MULTIPLIER = 1.5;
export const MIN_HOURLY_RATE = 1;
export const MAX_HOURLY_RATE = 1000;
