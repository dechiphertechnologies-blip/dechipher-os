/* Categories for the company ledger and expense claims. Free text in the database, so new ones can be added here. */
export const INCOME_CATEGORIES = ["Client payments", "Retainers", "Venture remittance", "Capital", "Grants", "Interest", "Other income"] as const;
export const EXPENSE_CATEGORIES = [
  "Office & admin", "Rent & utilities", "Internet & data", "Cloud & software", "Equipment", "Transport & logistics",
  "Marketing & media", "Production (shoots, printing)", "Professional fees", "Contractors & freelancers", "Training",
  "Bank charges", "Taxes & levies", "Other expenses",
] as const;
export const CLAIM_CATEGORIES = ["Transport & logistics", "Internet & data", "Office & admin", "Marketing & media", "Production (shoots, printing)", "Client entertainment", "Equipment", "Training", "Other expenses"] as const;
export const SYSTEM_CATEGORIES = ["Client funds earned", "Earned funds reversed", "Retainer fee", "Salaries & wages", "Employer pension", "Expense claims"];
export const MAX_RECEIPT_MB = 10;
export const CLAIM_STATUS: Record<string, { label: string; tone: "amber" | "navy" | "neutral" | "green" }> = {
  submitted: { label: "Waiting for Finance", tone: "amber" }, approved: { label: "Approved, to be paid", tone: "navy" },
  rejected: { label: "Declined", tone: "neutral" }, paid: { label: "Paid", tone: "green" },
};
export const safeFileName = (n: string) => n.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "receipt";
