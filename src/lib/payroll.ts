/* Monthly pay calculation (Nigeria).
   PAYE uses the annual bands in payroll_settings (Nigeria Tax Act 2025 by default):
   taxable income = annual gross − employee pension − NHF − rent relief.
   A one-off bonus is taxed as the extra annual tax it causes, all in that month. */

export type Band = { upto: number | null; rate: number };
export type PayrollSettings = {
  pension_employee_rate: number; pension_employer_rate: number; pension_enabled: boolean;
  nhf_rate: number; nhf_enabled: boolean; rent_relief_rate: number; rent_relief_cap: number; tax_bands: Band[];
};
export type PayInput = { basic: number; housing: number; transport: number; other_allowances: number; bonus: number; other_deductions: number; annual_rent: number };
export type PayResult = {
  gross: number; pension_employee: number; pension_employer: number; nhf: number; rent_relief: number;
  taxable_annual: number; paye: number; net: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Annual tax on an annual taxable income, applying the bands in order. */
export function annualTax(taxable: number, bands: Band[]) {
  let tax = 0, lower = 0;
  for (const b of bands) {
    if (taxable <= lower) break;
    const upper = b.upto ?? Infinity;
    tax += (Math.min(taxable, upper) - lower) * (b.rate / 100);
    lower = upper;
  }
  return tax;
}

export function computePay(i: PayInput, s: PayrollSettings): PayResult {
  const regular = i.basic + i.housing + i.transport + i.other_allowances;
  const gross = regular + i.bonus;
  const pensionBase = i.basic + i.housing + i.transport;
  const pension_employee = s.pension_enabled ? r2(pensionBase * s.pension_employee_rate / 100) : 0;
  const pension_employer = s.pension_enabled ? r2(pensionBase * s.pension_employer_rate / 100) : 0;
  const nhf = s.nhf_enabled ? r2(i.basic * s.nhf_rate / 100) : 0;
  const rent_relief_annual = Math.min(i.annual_rent * s.rent_relief_rate / 100, s.rent_relief_cap);
  const regularTaxable = Math.max(0, (regular - pension_employee - nhf) * 12 - rent_relief_annual);
  const taxWithoutBonus = annualTax(regularTaxable, s.tax_bands);
  const bonusTax = i.bonus > 0 ? annualTax(regularTaxable + i.bonus, s.tax_bands) - taxWithoutBonus : 0;
  const paye = r2(taxWithoutBonus / 12 + bonusTax);
  const net = r2(gross - pension_employee - nhf - paye - i.other_deductions);
  return {
    gross: r2(gross), pension_employee, pension_employer, nhf, rent_relief: r2(rent_relief_annual / 12),
    taxable_annual: r2(regularTaxable + i.bonus), paye, net,
  };
}

export const monthLabel = (period: string) =>
  new Date(period + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export const RUN_TONE = { draft: "neutral", submitted: "amber", approved: "blue", paid: "green", cancelled: "red" } as const;
export const RUN_TEXT = { draft: "Draft", submitted: "Awaiting approval", approved: "Approved · to pay", paid: "Paid", cancelled: "Cancelled" } as const;
