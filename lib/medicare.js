"use strict";
/**
 * Medicare Enrollment Cost Planner — pure calculation engine.
 * Sample/illustrative figures only. Not CMS figures, not benefits advice.
 * All money is integer cents internally; inputs are dollars.
 */
const cents = (d) => Math.round(Number(d) * 100);
const dollars = (c) => Math.round(c) / 100;

// Illustrative sample constants (NOT current CMS amounts)
const SAMPLE = {
  partBBaseMonthly: 185,        // sample standard Part B premium
  partDBaseMonthly: 35,         // sample base beneficiary premium for Part D penalty
  medigapMonthly: 140,          // sample Medigap premium
  advantageMonthly: 30,         // sample Medicare Advantage premium (includes drug cover)
  partBDeductibleAnnual: 240,   // sample Part B deductible
  partADeductiblePerStay: 1600, // sample hospital deductible per benefit period
  advantageOopMaxAnnual: 4500,  // sample Advantage out-of-pocket maximum
  advantageCopays: { primary: 0, specialist: 40, hospitalDay: 300 },
  drugCopayRate: { original: 0.25, medigap: 0.25, advantage: 0.20 },
};

// Sample IRMAA-style tiers (illustrative thresholds/surcharges, single filer)
const IRMAA_TIERS = [
  { maxIncome: 100000, partB: 0, partD: 0, label: "Standard" },
  { maxIncome: 125000, partB: 70, partD: 13, label: "Tier 1" },
  { maxIncome: 160000, partB: 175, partD: 33, label: "Tier 2" },
  { maxIncome: 200000, partB: 280, partD: 54, label: "Tier 3" },
  { maxIncome: Infinity, partB: 385, partD: 75, label: "Tier 4" },
];

const DEFAULT_PLAN = {
  monthsFrom65: 0,          // negative = before 65th birthday month, positive = after
  monthsDelayedPartB: 0,    // months without creditable coverage after eligibility
  monthsDelayedPartD: 0,
  annualIncome: 85000,      // for sample IRMAA tier
  primaryVisits: 4,
  specialistVisits: 6,
  outpatientCost: 3000,     // annual Medicare-approved outpatient amount, dollars
  hospitalStays: 0,
  hospitalDays: 0,
  monthlyDrugCost: 220,     // full monthly prescription cost before plan share
  yearsOnMedicare: 20,     // horizon for lifetime penalty cost
};

const RANGES = {
  monthsFrom65: [-24, 120], monthsDelayedPartB: [0, 240], monthsDelayedPartD: [0, 240],
  annualIncome: [0, 2000000], primaryVisits: [0, 100], specialistVisits: [0, 100],
  outpatientCost: [0, 500000], hospitalStays: [0, 20], hospitalDays: [0, 365],
  monthlyDrugCost: [0, 20000], yearsOnMedicare: [1, 50],
};

function validate(input = {}) {
  const plan = { ...DEFAULT_PLAN, ...input };
  const errors = {};
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    const v = Number(plan[k]);
    if (!Number.isFinite(v) || v < lo || v > hi) errors[k] = `Must be between ${lo} and ${hi}`;
    else plan[k] = v;
  }
  if (plan.hospitalDays > 0 && plan.hospitalStays === 0)
    errors.hospitalStays = "Hospital days need at least one hospital stay";
  if (Object.keys(errors).length) { const e = new Error("Validation failed"); e.errors = errors; throw e; }
  return plan;
}

function irmaaTier(annualIncome) {
  return IRMAA_TIERS.find((t) => annualIncome <= t.maxIncome);
}

/** Part B late penalty: +10% of standard premium per full 12 months delayed, permanent. */
function partBPenalty(monthsDelayed) {
  const fullYears = Math.floor(monthsDelayed / 12);
  return { fullYears, rate: fullYears * 0.10,
           monthlyCents: cents(SAMPLE.partBBaseMonthly * fullYears * 0.10) };
}
/** Part D late penalty: 1% of base beneficiary premium per month delayed, permanent. */
function partDPenalty(monthsDelayed) {
  return { months: monthsDelayed, rate: monthsDelayed * 0.01,
           monthlyCents: cents(SAMPLE.partDBaseMonthly * monthsDelayed * 0.01) };
}

/** Enrollment window status relative to the 65th birthday month (month 0). */
function enrollmentWindow(monthsFrom65) {
  if (monthsFrom65 < -3) return { status: "before-iep", label: "Before Initial Enrollment Period",
    detail: `Initial Enrollment Period opens in ${-3 - monthsFrom65} month(s) (3 months before the 65th birthday month).` };
  if (monthsFrom65 <= 3) return { status: "in-iep", label: "In Initial Enrollment Period",
    detail: "7-month window: 3 months before, the birthday month, and 3 months after turning 65." };
  return { status: "after-iep", label: "After Initial Enrollment Period",
    detail: "Late enrollment may mean coverage gaps and permanent Part B / Part D penalties unless a Special Enrollment Period applies." };
}

function analyze(input = {}) {
  const p = validate(input);
  const tier = irmaaTier(p.annualIncome);
  const penB = partBPenalty(p.monthsDelayedPartB);
  const penD = partDPenalty(p.monthsDelayedPartD);

  // Monthly premiums (cents)
  const partB = cents(SAMPLE.partBBaseMonthly) + cents(tier.partB) + penB.monthlyCents;
  const partD = cents(SAMPLE.partDBaseMonthly) + cents(tier.partD) + penD.monthlyCents;
  const medigap = cents(SAMPLE.medigapMonthly);
  const advantage = cents(SAMPLE.advantageMonthly);

  // Annual medical cost sharing before plan design
  const approvedOutpatient = cents(p.outpatientCost)
    + cents(p.primaryVisits * 120) + cents(p.specialistVisits * 200); // sample approved amounts
  const hospitalDeductibles = cents(p.hospitalStays * SAMPLE.partADeductiblePerStay);
  const partBDeductible = Math.min(cents(SAMPLE.partBDeductibleAnnual), approvedOutpatient);

  // Option 1: Original Medicare + Medigap + Part D (Medigap absorbs coinsurance + hospital deductible in this sample)
  const optMedigap = {
    id: "original-medigap", name: "Original Medicare + Medigap + Part D",
    monthlyPremiumCents: partB + partD + medigap,
    medicalCostSharingCents: partBDeductible,
    drugCostCents: cents(p.monthlyDrugCost * 12 * SAMPLE.drugCopayRate.medigap),
    oopMaxCents: null, worstCaseNote: "Cost sharing stays low; premiums are the main cost.",
  };
  // Option 2: Original Medicare + Part D, no supplement (20% coinsurance, no OOP max)
  const coinsurance = Math.round(Math.max(0, approvedOutpatient - partBDeductible) * 0.20);
  const optOriginal = {
    id: "original-only", name: "Original Medicare + Part D (no supplement)",
    monthlyPremiumCents: partB + partD,
    medicalCostSharingCents: partBDeductible + coinsurance + hospitalDeductibles,
    drugCostCents: cents(p.monthlyDrugCost * 12 * SAMPLE.drugCopayRate.original),
    oopMaxCents: null, worstCaseNote: "No out-of-pocket maximum: 20% coinsurance is uncapped.",
  };
  // Option 3: Medicare Advantage (sample copays, OOP max caps medical cost sharing)
  const maCopays = cents(p.primaryVisits * SAMPLE.advantageCopays.primary
    + p.specialistVisits * SAMPLE.advantageCopays.specialist
    + p.hospitalDays * SAMPLE.advantageCopays.hospitalDay)
    + Math.round(approvedOutpatient * 0.10); // sample 10% outpatient share
  const optAdvantage = {
    id: "advantage", name: "Medicare Advantage (sample plan, drug cover included)",
    monthlyPremiumCents: partB + advantage + penD.monthlyCents + cents(tier.partD),
    medicalCostSharingCents: Math.min(maCopays, cents(SAMPLE.advantageOopMaxAnnual)),
    drugCostCents: cents(p.monthlyDrugCost * 12 * SAMPLE.drugCopayRate.advantage),
    oopMaxCents: cents(SAMPLE.advantageOopMaxAnnual),
    worstCaseNote: "Medical cost sharing capped at the sample out-of-pocket maximum.",
  };

  const options = [optMedigap, optOriginal, optAdvantage].map((o) => ({
    ...o,
    annualPremiumCents: o.monthlyPremiumCents * 12,
    annualTotalCents: o.monthlyPremiumCents * 12 + o.medicalCostSharingCents + o.drugCostCents,
    monthlyPremium: dollars(o.monthlyPremiumCents),
    annualTotal: dollars(o.monthlyPremiumCents * 12 + o.medicalCostSharingCents + o.drugCostCents),
  })).sort((a, b) => a.annualTotalCents - b.annualTotalCents);

  const lifetimePenaltyCents = (penB.monthlyCents + penD.monthlyCents) * 12 * p.yearsOnMedicare;
  const warnings = [];
  if (penB.fullYears > 0) warnings.push(`Part B late penalty: +${penB.rate * 100}% ($${dollars(penB.monthlyCents)}/mo) for ${penB.fullYears} full year(s) delayed — it generally lasts as long as you have Part B.`);
  if (penD.months > 0) warnings.push(`Part D late penalty: ${penD.months}% of the sample base premium ($${dollars(penD.monthlyCents)}/mo) — generally permanent.`);
  if (tier.partB > 0) warnings.push(`Sample IRMAA ${tier.label}: +$${tier.partB}/mo Part B and +$${tier.partD}/mo Part D at this income.`);
  if (p.hospitalStays > 0) warnings.push("Original Medicare without a supplement leaves the hospital deductible and 20% coinsurance uncapped.");

  return {
    plan: p, sample: SAMPLE, irmaa: tier,
    penalties: { partB: penB, partD: penD, lifetimeCents: lifetimePenaltyCents, lifetime: dollars(lifetimePenaltyCents) },
    window: enrollmentWindow(p.monthsFrom65),
    options, cheapestId: options[0].id, warnings,
    disclaimer: "Sample/illustrative figures only — not CMS amounts and not benefits advice.",
  };
}

/** Sensitivity: low/base/high care use, and cost of delaying Part B one more year. */
function sensitivity(input = {}) {
  const p = validate(input);
  const scale = (f) => analyze({ ...p,
    primaryVisits: Math.round(p.primaryVisits * f), specialistVisits: Math.round(p.specialistVisits * f),
    outpatientCost: Math.round(p.outpatientCost * f), monthlyDrugCost: Math.round(p.monthlyDrugCost * f) });
  const pick = (a) => Object.fromEntries(a.options.map((o) => [o.id, o.annualTotal]));
  const delayed = analyze({ ...p, monthsDelayedPartB: p.monthsDelayedPartB + 12, monthsDelayedPartD: p.monthsDelayedPartD + 12 });
  return {
    lowUse: pick(scale(0.5)), baseUse: pick(analyze(p)), highUse: pick(scale(2)),
    delayOneMoreYear: { lifetimePenalty: delayed.penalties.lifetime,
      extraLifetimePenalty: dollars(delayed.penalties.lifetimeCents - analyze(p).penalties.lifetimeCents) },
  };
}

function createStore() {
  let nextId = 1; const items = [];
  return {
    list: () => [...items],
    add(name, plan) {
      const scenario = { id: nextId++, name: String(name || "Scenario").slice(0, 80),
        analysis: analyze(plan) };
      items.push(scenario); return scenario;
    },
    remove(id) { const i = items.findIndex((s) => s.id === Number(id));
      if (i < 0) return false; items.splice(i, 1); return true; },
  };
}

module.exports = { SAMPLE, IRMAA_TIERS, DEFAULT_PLAN, validate, irmaaTier,
  partBPenalty, partDPenalty, enrollmentWindow, analyze, sensitivity, createStore };
