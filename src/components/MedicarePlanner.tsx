import React, { useEffect, useState } from "react";
import type { MedicareAnalysis, MedicarePlan } from "../types";

const DEFAULTS: MedicarePlan = {
  monthsFrom65: 0, monthsDelayedPartB: 0, monthsDelayedPartD: 0,
  annualIncome: 85000, primaryVisits: 4, specialistVisits: 6,
  outpatientCost: 3000, hospitalStays: 0, hospitalDays: 0,
  monthlyDrugCost: 220, yearsOnMedicare: 20,
};

const FIELDS: Array<[keyof MedicarePlan, string]> = [
  ["monthsFrom65", "Months from 65th birthday month"],
  ["monthsDelayedPartB", "Months delayed Part B"],
  ["monthsDelayedPartD", "Months delayed Part D"],
  ["annualIncome", "Annual income ($) — sample IRMAA tier"],
  ["primaryVisits", "Primary-care visits / year"],
  ["specialistVisits", "Specialist visits / year"],
  ["outpatientCost", "Outpatient approved cost / year ($)"],
  ["hospitalStays", "Hospital stays / year"],
  ["hospitalDays", "Hospital days / year"],
  ["monthlyDrugCost", "Prescription cost / month ($)"],
];

/**
 * React/TypeScript source for the planner UI.
 * Note: this source is not wired to a build tool in this repo — `npm start`
 * serves the demo page in public/index.html, which calls the same REST API.
 */
export default function MedicarePlanner() {
  const [plan, setPlan] = useState<MedicarePlan>(DEFAULTS);
  const [analysis, setAnalysis] = useState<MedicareAnalysis | null>(null);
  const [error, setError] = useState<string>("");

  async function analyze() {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(plan),
    });
    if (!res.ok) { setError("Please check the highlighted inputs."); return; }
    setError("");
    const data = await res.json();
    setAnalysis(data.analysis as MedicareAnalysis);
  }

  useEffect(() => { void analyze(); }, []);

  return (
    <main>
      <h1>Medicare Enrollment Cost Planner</h1>
      <p>Sample data only — illustrative figures, not CMS amounts or benefits advice.</p>
      <form aria-label="Medicare plan inputs"
        onSubmit={(e) => { e.preventDefault(); void analyze(); }}>
        {FIELDS.map(([key, label]) => (
          <label key={key}>{label}
            <input type="number" value={plan[key]}
              onChange={(e) => setPlan({ ...plan, [key]: Number(e.target.value) })} />
          </label>
        ))}
        <button type="submit">Compare options</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {analysis && (
        <section aria-live="polite">
          <h2>{analysis.window.label}</h2>
          <p>{analysis.window.detail}</p>
          {analysis.options.map((o) => (
            <article key={o.id}>
              <h3>{o.name}{o.id === analysis.cheapestId ? " ★ lowest total" : ""}</h3>
              <p>${o.annualTotal.toLocaleString()} / year — premium ${o.monthlyPremium}/mo</p>
              <p>{o.worstCaseNote}</p>
            </article>
          ))}
          {analysis.warnings.length > 0 && (
            <ul>{analysis.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          )}
          <p>Lifetime late-penalty cost: ${analysis.penalties.lifetime.toLocaleString()}</p>
          <p>{analysis.disclaimer}</p>
        </section>
      )}
    </main>
  );
}
