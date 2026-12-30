export interface MedicarePlan {
  monthsFrom65: number;
  monthsDelayedPartB: number;
  monthsDelayedPartD: number;
  annualIncome: number;
  primaryVisits: number;
  specialistVisits: number;
  outpatientCost: number;
  hospitalStays: number;
  hospitalDays: number;
  monthlyDrugCost: number;
  yearsOnMedicare: number;
}

export interface MedicareOption {
  id: string;
  name: string;
  monthlyPremium: number;
  annualTotal: number;
  medicalCostSharingCents: number;
  drugCostCents: number;
  worstCaseNote: string;
}

export interface MedicareAnalysis {
  window: { status: string; label: string; detail: string };
  options: MedicareOption[];
  cheapestId: string;
  warnings: string[];
  penalties: { lifetime: number };
  disclaimer: string;
}
