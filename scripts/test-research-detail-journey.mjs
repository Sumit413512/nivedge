import { readFileSync } from "node:fs";

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const opportunity = readFileSync("src/app/opportunities/[versionId]/page.tsx", "utf8");
const expert = readFileSync("src/app/experts/[slug]/page.tsx", "utf8");
const opportunityStyles = readFileSync("src/app/opportunities/[versionId]/opportunity-detail.module.css", "utf8");
const expertStyles = readFileSync("src/app/experts/[slug]/evidence-passport-page.module.css", "utf8");

for (const text of ["Evidence dossier", "Source reference", "Evidence as of", "Method version", "Highest verification layer", "Limitation:", "Build paper plan"]) {
  assert(opportunity.includes(text), `Saved-version detail is missing ${text}.`);
}
assert(opportunity.includes("researchPaperPlanHref(opportunity, { symbol, expiry, strike, optionSide })") && opportunity.includes("expert.sourceLabel") && opportunity.includes("externalVerificationReference"),
  "Saved-version detail must reuse evidence/source projections and preserve matching instrument context through paper navigation.");
assert(opportunity.includes("Evidence record unavailable") && opportunity.includes("Paper planning remains hypothetical"),
  "Saved-version detail must fail closed when eligible evidence is unavailable.");
for (const text of ["Eligible expert profile", "Can publish", "Source", "Record sets", "RegistrationIdentity", "EvidenceCoverage", "Limitation:"]) {
  assert(expert.includes(text), `Expert trust detail is missing ${text}.`);
}
assert(opportunity.includes('contextHref("/research")') && expert.includes('contextHref("/research")') && expert.includes('contextHref("/verification")'),
  "Evidence detail routes must preserve the Research and verification journey together with active instrument context.");
assert(opportunityStyles.includes("@media (max-width: 680px)") && expertStyles.includes("@media (max-width: 680px)") && opportunityStyles.includes("font-variant-numeric: tabular-nums"),
  "Trust detail layouts must remain responsive with aligned numeric evidence fields.");
for (const unsafe of ["fetch(", "createClient(", "supabase.", "submitOrder(", "guaranteed", "sure-shot"]) {
  assert(!`${opportunity}\n${expert}`.toLowerCase().includes(unsafe.toLowerCase()), `Trust detail activated unsupported behavior: ${unsafe}`);
}

console.log("Research detail journey tests passed: saved version, evidence dossier, expert eligibility, paper handoff and responsive trust boundaries verified.");
