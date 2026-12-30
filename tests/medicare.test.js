"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_PLAN, validate, irmaaTier, partBPenalty, partDPenalty,
  enrollmentWindow, analyze, sensitivity, createStore } = require("../lib/medicare");

test("defaults validate and analyze into three sorted options", () => {
  const a = analyze({});
  assert.equal(a.options.length, 3);
  assert.ok(a.options[0].annualTotalCents <= a.options[1].annualTotalCents);
  assert.ok(a.options[1].annualTotalCents <= a.options[2].annualTotalCents);
  assert.equal(a.cheapestId, a.options[0].id);
});
test("annual total = 12x premium + medical + drug for every option", () => {
  for (const o of analyze({ hospitalStays: 1, hospitalDays: 3 }).options)
    assert.equal(o.annualTotalCents,
      o.monthlyPremiumCents * 12 + o.medicalCostSharingCents + o.drugCostCents);
});
test("Part B penalty is 10% per full 12 months only", () => {
  assert.equal(partBPenalty(11).monthlyCents, 0);
  assert.equal(partBPenalty(12).monthlyCents, 1850);       // 10% of $185
  assert.equal(partBPenalty(25).monthlyCents, 3700);       // 2 full years
});
test("Part D penalty is 1% of base premium per month", () => {
  assert.equal(partDPenalty(0).monthlyCents, 0);
  assert.equal(partDPenalty(10).monthlyCents, 350);        // 10% of $35
});
test("IRMAA tiers step up with income", () => {
  assert.equal(irmaaTier(90000).partB, 0);
  assert.equal(irmaaTier(110000).label, "Tier 1");
  assert.equal(irmaaTier(500000).label, "Tier 4");
});
test("enrollment window: before / in / after IEP", () => {
  assert.equal(enrollmentWindow(-6).status, "before-iep");
  assert.equal(enrollmentWindow(0).status, "in-iep");
  assert.equal(enrollmentWindow(3).status, "in-iep");
  assert.equal(enrollmentWindow(9).status, "after-iep");
});
test("penalties raise every option's premium", () => {
  const base = analyze({}); const late = analyze({ monthsDelayedPartB: 24, monthsDelayedPartD: 24 });
  for (const o of late.options) {
    const b = base.options.find((x) => x.id === o.id);
    assert.ok(o.monthlyPremiumCents > b.monthlyPremiumCents, o.id);
  }
});
test("lifetime penalty = monthly penalties x 12 x years", () => {
  const a = analyze({ monthsDelayedPartB: 12, monthsDelayedPartD: 12, yearsOnMedicare: 20 });
  const monthly = a.penalties.partB.monthlyCents + a.penalties.partD.monthlyCents;
  assert.equal(a.penalties.lifetimeCents, monthly * 12 * 20);
});
test("Medigap absorbs coinsurance: cost sharing is just the deductible", () => {
  const a = analyze({ outpatientCost: 20000, hospitalStays: 1, hospitalDays: 4 });
  const m = a.options.find((o) => o.id === "original-medigap");
  assert.equal(m.medicalCostSharingCents, 24000); // $240 sample deductible
});
test("Original-only coinsurance is uncapped and grows with care", () => {
  const low = analyze({ outpatientCost: 1000 }).options.find((o) => o.id === "original-only");
  const high = analyze({ outpatientCost: 100000 }).options.find((o) => o.id === "original-only");
  assert.ok(high.medicalCostSharingCents > low.medicalCostSharingCents * 10);
  assert.equal(high.oopMaxCents, null);
});
test("Advantage medical cost sharing is capped at the OOP max", () => {
  const a = analyze({ outpatientCost: 200000, specialistVisits: 50, hospitalStays: 2, hospitalDays: 20 });
  const ma = a.options.find((o) => o.id === "advantage");
  assert.equal(ma.medicalCostSharingCents, 450000); // $4,500 sample cap
});
test("hospital deductible hits Original-only but not Medigap", () => {
  const a = analyze({ hospitalStays: 2, hospitalDays: 6 });
  const orig = a.options.find((o) => o.id === "original-only");
  const med = a.options.find((o) => o.id === "original-medigap");
  assert.ok(orig.medicalCostSharingCents >= 320000); // 2 x $1,600
  assert.equal(med.medicalCostSharingCents, 24000);
});
test("warnings flag penalties and IRMAA", () => {
  const a = analyze({ monthsDelayedPartB: 12, annualIncome: 150000 });
  assert.ok(a.warnings.some((w) => w.includes("Part B late penalty")));
  assert.ok(a.warnings.some((w) => w.includes("IRMAA")));
});
test("sensitivity: high use costs more; delaying adds lifetime penalty", () => {
  const s = sensitivity({});
  assert.ok(s.highUse["original-only"] > s.lowUse["original-only"]);
  assert.ok(s.delayOneMoreYear.extraLifetimePenalty > 0);
});
test("validation rejects out-of-range and inconsistent input", () => {
  assert.throws(() => validate({ annualIncome: -1 }), /Validation/);
  assert.throws(() => validate({ hospitalDays: 3, hospitalStays: 0 }), /Validation/);
  assert.throws(() => analyze({ monthsDelayedPartB: 999 }), /Validation/);
});
test("scenario store adds, lists and removes", () => {
  const store = createStore();
  const s = store.add("On time", {});
  assert.equal(store.list().length, 1);
  assert.equal(s.analysis.options.length, 3);
  assert.equal(store.remove(s.id), true);
  assert.equal(store.remove(999), false);
});
