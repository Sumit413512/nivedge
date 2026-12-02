import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) throw new Error(message); }

const page = read("src/app/paper-trades/page.tsx");
const pageStyles = read("src/app/paper-trades/paper-trades-page.module.css");
const drafts = read("src/app/paper-trades/session-drafts.tsx");
const planner = read("src/app/trader/manual-paper-plan.tsx");
const brokerPlanner = read("src/app/trader/broker-manual-paper-plan.tsx");
const brokerDrafts = read("src/app/paper-trades/broker-session-drafts.tsx");
const derivativePlanner = read("src/app/development/brokers/broker-derivative-paper-plan.tsx");
const derivativeDrafts = read("src/app/paper-trades/broker-derivative-session-drafts.tsx");
const derivativePositions = read("src/app/paper-trades/broker-derivative-session-positions.tsx");
const derivativeJournal = read("src/app/paper-trades/broker-derivative-durable-journal.tsx");
const derivativeAnalytics = read("src/app/paper-trades/broker-derivative-review-analytics.tsx");
const derivativeFilter = read("src/modules/paper-trading/broker-derivative-review-filter.ts");
const derivativeRiskReview = read("src/app/paper-trades/broker-derivative-risk-normalized-review.tsx");
const derivativeRiskModel = read("src/modules/paper-trading/broker-derivative-risk-normalized-review.ts");
const derivativeReport = read("src/modules/paper-trading/broker-derivative-review-report.ts");
const derivativeCohorts = read("src/app/paper-trades/broker-derivative-review-cohorts.tsx");
const derivativeCohortModel = read("src/modules/paper-trading/broker-derivative-review-cohorts.ts");
const derivativePlanExit = read("src/app/paper-trades/broker-derivative-plan-vs-exit-review.tsx");
const derivativePlanExitModel = read("src/modules/paper-trading/broker-derivative-plan-vs-exit-review.ts");
const derivativeScopeComparison = read("src/app/paper-trades/broker-derivative-review-scope-comparison.tsx");
const derivativeScopeComparisonModel = read("src/modules/paper-trading/broker-derivative-review-scope-comparison.ts");
const derivativeSavedViewComparison = read("src/app/paper-trades/broker-derivative-saved-view-comparison.tsx");
const derivativeSavedViewComparisonModel = read("src/modules/paper-trading/broker-derivative-saved-view-comparison.ts");
const derivativeReviewPresets = read("src/modules/paper-trading/broker-derivative-review-presets.ts");
const derivativeReviewPresetBackup = read("src/modules/paper-trading/broker-derivative-review-preset-backup.ts");
const brokerContextBar = read("src/components/broker-instrument-context-bar.tsx");
const draftStyles = read("src/app/paper-trades/session-drafts.module.css");
const states = read("src/components/paper-trading/paper-trade-route-state.tsx");
const detail = read("src/components/paper-trading/paper-trade-detail-view.tsx");
const draftReferenceEvidence = read("src/modules/paper-trading/manual-draft-reference-evidence.ts");

for (const copy of [
  "Plan the trade. Record the decision. Review the outcome.",
  "Paper trade lifecycle",
  "Paper Trades and journal",
  "Private account record"
]) assert(page.includes(copy), `Paper Trades control room is missing: ${copy}`);

for (const stage of ["Draft", "Waiting", "Simulated"]) {
  assert(page.includes(stage), `Paper lifecycle is missing ${stage}.`);
}
assert(page.includes("PAPER / SIMULATED — NO BROKER EXECUTION") || states.includes("PAPER / SIMULATED — NO BROKER EXECUTION"), "Paper-only boundary must remain visible.");
assert(page.includes("<SessionDrafts") && page.includes("<BrokerSessionDrafts") && page.includes("<BrokerDerivativeSessionDrafts") && page.includes("<BrokerDerivativeSessionPositions") && page.includes("<BrokerDerivativeDurableJournal") && page.includes("PaperTradePortfolioRouteState"), "Page must compose option drafts, cash broker drafts, derivative broker drafts, derivative simulated positions and durable account history without conflating them.");
assert(page.includes("accountHistorySelection") && page.includes("selection={accountHistorySelection}"), "Validated instrument context must be passed as a filter request only at the ready account-history presentation boundary.");
assert(page.includes("readInstrumentContext") && page.includes('current="paper-trades"') && page.includes("symbol={symbol}") && page.includes("expiry={expiry}") && page.includes("strike={strike}") && page.includes("optionSide={optionSide}"), "Paper Trades must preserve validated instrument and contract context without using URL state as account-history evidence.");
assert(page.includes("filters only against durable stored option identity") && page.includes("never inferred from a trading symbol"), "Private account history must use URL selection only to filter durable stored option identity, never to infer legacy records.");

assert(
  page.includes("readBrokerWorkflowInstrument(params.broker)") &&
    page.includes("BrokerInstrumentContextBar") &&
    page.includes('current="paper-trades"') &&
    page.includes("<BrokerSessionDrafts instrument={brokerInstrument}") &&
    page.includes("This URL does not use a Zerodha symbol to infer or filter durable paper-account history."),
  "Paper Trades must preserve broker context for session drafts while refusing to infer durable account history from a broker URL."
);
assert(
  brokerContextBar.includes('brokerWorkflowHref("/paper-trades", instrument)') &&
    brokerContextBar.includes("Paper Trades"),
  "Broker workflow rail must include the broker-context Paper Trades destination."
);
assert(
  brokerPlanner.includes("Manual broker-linked cash planner") &&
    brokerPlanner.includes("saveBrokerManualDraft") &&
    brokerPlanner.includes('brokerWorkflowHref("/paper-trades", instrument)') &&
    brokerPlanner.includes("does not fetch a price") &&
    brokerPlanner.includes("Derivative lot size, margin and contract multipliers are intentionally outside this cash-only planner."),
  "Manual broker planner must stay cash-only, user-input-only and carry exact context into Paper Trades."
);
assert(
  brokerDrafts.includes("Broker-linked draft desk") &&
    brokerDrafts.includes("Broker-linked manual cash drafts") &&
    brokerDrafts.includes("Broker drafts") &&
    brokerDrafts.includes("Cash instruments") &&
    brokerDrafts.includes("Broker planned risk") &&
    brokerDrafts.includes("readBrokerManualDrafts") &&
    brokerDrafts.includes("brokerManualDraftKey(draft) === instrument.instrument") &&
    brokerDrafts.includes("exportBrokerManualDrafts") &&
    brokerDrafts.includes("importBrokerManualDrafts") &&
    brokerDrafts.includes('brokerWorkflowHref("/trader", workflowInstrument, "#paper-trade")') &&
    brokerDrafts.includes("not Zerodha orders") &&
    brokerDrafts.includes("not account records"),
  "Broker session draft desk must scope exact broker context, preserve full backup scope and distinguish manual drafts from broker/account truth."
);

assert(
  derivativePlanner.includes("Verified broker-linked derivative planner") &&
    derivativePlanner.includes("actual Kite lot size and tick size") &&
    derivativePlanner.includes("brokerDerivativePriceAligned") &&
    derivativePlanner.includes("saveBrokerDerivativeDraft") &&
    derivativePlanner.includes("No Zerodha order, fill, margin reservation or account position was created.") &&
    derivativeDrafts.includes("Verified derivative draft desk") &&
    derivativeDrafts.includes("Broker-linked NFO/BFO paper drafts") &&
    derivativeDrafts.includes("readBrokerDerivativeDrafts") &&
    derivativeDrafts.includes("draft.instrument === scope") &&
    derivativeDrafts.includes("exportBrokerDerivativeDrafts") &&
    derivativeDrafts.includes("importBrokerDerivativeDrafts") &&
    derivativeDrafts.includes("provider instrument token") &&
    derivativeDrafts.includes("Re-verify contract") &&
    derivativeDrafts.includes("not broker orders, fills"),
  "Derivative session drafts must preserve provider contract identity, verified lot/tick snapshots, full backup scope and paper-only semantics."
);

assert(
  derivativeAnalytics.includes("Paper review analytics") &&
    derivativeAnalytics.includes("Simulated result pattern") &&
    derivativeAnalytics.includes("NOT BROKER P&amp;L") &&
    derivativeAnalytics.includes("not an account equity curve") &&
    derivativeAnalytics.includes("Sequence drawdown") &&
    derivativeAnalytics.includes("Exit reason mix") &&
    derivativeAnalytics.includes("Direction review") &&
    derivativeAnalytics.includes("Review-note coverage") &&
    derivativeAnalytics.includes("reviewNoteCoverage"),
  "Derivative review analytics must remain explicitly simulated, bounded to review history and separate from broker/account performance claims."
);

assert(
  derivativeJournal.includes("BrokerDerivativeRiskNormalizedReviewPanel") &&
    derivativeRiskReview.includes("Risk-normalized paper review") &&
    derivativeRiskReview.includes("NOT BROKER RISK") &&
    derivativeRiskReview.includes("Average net R") &&
    derivativeRiskReview.includes("Simulated profit factor") &&
    derivativeRiskReview.includes("Avg risk at entry") &&
    derivativeRiskReview.includes("Avg target R") &&
    derivativeRiskReview.includes("Avg entry deviation") &&
    derivativeRiskModel.includes("riskAtSimulatedEntry") &&
    derivativeRiskModel.includes("adverseEntryDeviationTicks") &&
    derivativeRiskModel.includes("parseBrokerDerivativePaperJournalEntry"),
  "Derivative risk-normalized review must remain derived from validated simulated entries and visibly separate from broker/account risk."
);

assert(
  derivativeJournal.includes("BrokerDerivativeReviewCohortsPanel") &&
    derivativeCohorts.includes("Filtered cohort review") &&
    derivativeCohorts.includes("Underlying × expiry × contract type") &&
    derivativeCohorts.includes("not a performance ranking") &&
    derivativeCohorts.includes("Samples") &&
    derivativeCohorts.includes("Avg net R") &&
    derivativeCohorts.includes("Contract type comparison") &&
    derivativeCohorts.includes("Direction comparison") &&
    derivativeCohorts.includes("Exit-method comparison") &&
    derivativeCohorts.includes("No matching simulated results.") &&
    derivativeCohortModel.includes("calculateBrokerDerivativeReviewCohorts") &&
    derivativeCohortModel.includes("calculateBrokerDerivativeReviewBreakdowns") &&
    derivativeCohortModel.includes("instrument_type") &&
    derivativeCohortModel.includes("exit_reason") &&
    derivativeCohortModel.includes("parseBrokerDerivativePaperJournalEntry") &&
    derivativeCohortModel.includes("calculateBrokerDerivativeRiskNormalizedEntry") &&
    derivativeCohortModel.includes("reviewCoverage"),
  "Derivative cohort review must group validated filtered paper history while showing sample size and avoiding broker/performance ranking claims."
);

assert(
  derivativeJournal.includes("BrokerDerivativePlanVsExitReviewPanel") &&
    derivativePlanExit.includes("Plan-vs-exit review") &&
    derivativePlanExit.includes("Saved plan vs simulated exit") &&
    derivativePlanExit.includes("DESCRIPTIVE ONLY") &&
    derivativePlanExit.includes("does not label the decision good, bad, late, compliant or optimal") &&
    derivativePlanExit.includes("Manual inside bounds") &&
    derivativePlanExit.includes("Manual after stop") &&
    derivativePlanExit.includes("Manual after target") &&
    derivativePlanExit.includes("not claims of broker-side automatic execution") &&
    derivativePlanExitModel.includes("manual_after_stop_boundary") &&
    derivativePlanExitModel.includes("manual_after_target_boundary") &&
    derivativePlanExitModel.includes("calculateBrokerDerivativeRiskNormalizedEntry") &&
    derivativePlanExitModel.includes("parseBrokerDerivativePaperJournalEntry"),
  "Derivative plan-vs-exit review must remain a validated descriptive comparison of saved paper plans and simulated exits, never broker execution or decision-quality scoring."
);

assert(
  derivativeJournal.includes("BrokerDerivativeReviewScopeComparisonPanel") &&
    derivativeScopeComparison.includes("Filtered scope comparison") &&
    derivativeScopeComparison.includes("Current subset vs full review scope") &&
    derivativeScopeComparison.includes("DESCRIPTIVE DELTA") &&
    derivativeScopeComparison.includes("not improvement scores, rankings, statistical significance, causality or predictions") &&
    derivativeScopeComparison.includes("does not establish a better setup") &&
    derivativeScopeComparison.includes("simulated paper-review evidence only") &&
    derivativeScopeComparisonModel.includes("Selected derivative review entry is outside the full review scope.") &&
    derivativeScopeComparisonModel.includes("conflicts with its full-scope snapshot") &&
    derivativeScopeComparisonModel.includes("calculateBrokerDerivativeReviewAnalytics") &&
    derivativeScopeComparisonModel.includes("calculateBrokerDerivativeRiskNormalizedReview") &&
    derivativeScopeComparisonModel.includes("calculateBrokerDerivativePlanVsExitReview"),
  "Derivative review scope comparison must remain an exact-subset, descriptive simulated-review comparison without ranking, causality or broker-performance claims."
);

assert(
  derivativeJournal.includes("BrokerDerivativeSavedViewComparisonPanel") &&
    derivativeSavedViewComparison.includes("Saved-view comparison") &&
    derivativeSavedViewComparison.includes("Compare two saved review strategies") &&
    derivativeSavedViewComparison.includes("Choose saved view A") &&
    derivativeSavedViewComparison.includes("Choose saved view B") &&
    derivativeSavedViewComparison.includes("View B − View A") &&
    derivativeSavedViewComparison.includes("does not establish a better strategy") &&
    derivativeSavedViewComparison.includes("never sends an order to a broker") &&
    derivativeSavedViewComparisonModel.includes("calculateBrokerDerivativeSavedViewComparison") &&
    derivativeSavedViewComparisonModel.includes("filterBrokerDerivativeReviewEntries") &&
    derivativeSavedViewComparisonModel.includes("requires two different saved views") &&
    derivativeSavedViewComparisonModel.includes("overlapRate") &&
    derivativeSavedViewComparisonModel.includes("right.winRate - left.winRate") &&
    derivativeSavedViewComparisonModel.includes("parseBrokerDerivativeReviewPreset"),
  "Saved derivative review views must support validated peer comparison with overlap accounting and descriptive deltas, without free-text persistence, ranking claims or broker execution."
);

assert(
  derivativeJournal.includes("Export filtered JSON") &&
    derivativeJournal.includes("Export filtered CSV") &&
    derivativeJournal.includes("createBrokerDerivativeReviewReport") &&
    derivativeJournal.includes("not restorable and excludes review-note text") &&
    derivativeJournal.includes("Review-note text, provider tokens and broker/account secrets are excluded.") &&
    derivativeReport.includes("SIMULATED REVIEW ONLY — NOT BROKER STATEMENT / NOT ACCOUNT HISTORY") &&
    derivativeReport.includes("REVIEW NOTE TEXT EXCLUDED — COUNTS ONLY") &&
    derivativeReport.includes("restorable: false") &&
    derivativeReport.includes("brokerDerivativeReviewReportVersion = 3") &&
    derivativeReport.includes("riskAtSimulatedEntry") &&
    derivativeReport.includes("netR") &&
    !derivativeReport.includes("readonly reviewNotes"),
  "Filtered derivative review reports must be non-restorable, privacy-bounded, risk-normalized exports distinct from full-journal backup."
);

assert(
  derivativeJournal.includes("Review filters") &&
    derivativeJournal.includes("Search journal") &&
    derivativeJournal.includes("All outcomes") &&
    derivativeJournal.includes("All directions") &&
    derivativeJournal.includes("All exits") &&
    derivativeJournal.includes("Review state") &&
    derivativeJournal.includes("All exchanges") &&
    derivativeJournal.includes("All contract types") &&
    derivativeJournal.includes("Closed from") &&
    derivativeJournal.includes("Closed to") &&
    derivativeJournal.includes("Asia/Kolkata") &&
    derivativeJournal.includes("Sort review") &&
    derivativeJournal.includes("Reset filters") &&
    derivativeJournal.includes("filterBrokerDerivativeReviewEntries") &&
    derivativeJournal.includes("Backup and restore remain full-journal operations.") &&
    derivativeFilter.includes("brokerDerivativeReviewQueryLimit = 120") &&
    derivativeFilter.includes('brokerDerivativeReviewMarketTimeZone = "Asia/Kolkata"') &&
    derivativeFilter.includes("closedFrom") &&
    derivativeFilter.includes("closedTo") &&
    derivativeFilter.includes("instrumentType") &&
    derivativeFilter.includes("exchange") &&
    derivativeFilter.includes("parseBrokerDerivativePaperJournalEntry") &&
    derivativeFilter.includes("classifyBrokerDerivativeReviewOutcome"),
  "Derivative journal review filters must be validated, local to review display/analytics and unable to narrow portable backup scope."
);

assert(
  derivativeJournal.includes("Saved review views") &&
    derivativeJournal.includes("Save current view") &&
    derivativeJournal.includes("Choose saved view") &&
    derivativeJournal.includes("Apply view") &&
    derivativeJournal.includes("Delete view") &&
    derivativeJournal.includes("free-text search is never saved") &&
    derivativeJournal.includes("not included in journal backup") &&
    derivativeJournal.includes("createBrokerDerivativeReviewPreset") &&
    derivativeJournal.includes("readBrokerDerivativeReviewPresets") &&
    derivativeJournal.includes("removeBrokerDerivativeReviewPreset") &&
    derivativeReviewPresets.includes("nivedge.broker-derivative-review-presets.v1") &&
    derivativeReviewPresets.includes("brokerDerivativeReviewPresetLimit = 12") &&
    derivativeReviewPresets.includes('query: ""') &&
    derivativeReviewPresets.includes("parseBrokerDerivativeReviewFilter") &&
    derivativeReviewPresets.includes("filter.query !=="),
  "Derivative saved review views must remain browser-local structural-filter presets that exclude free-text search and stay outside journal backup/account sync."
);

assert(
  derivativeJournal.includes("Export saved views") &&
    derivativeJournal.includes("Restore saved views") &&
    derivativeJournal.includes("free-text search and review-note text are excluded") &&
    derivativeJournal.includes("separate from journal backup") &&
    derivativeJournal.includes("createBrokerDerivativeReviewPresetBackup") &&
    derivativeJournal.includes("importBrokerDerivativeReviewPresetBackup") &&
    derivativeReviewPresetBackup.includes("nivedge-broker-derivative-review-presets-backup") &&
    derivativeReviewPresetBackup.includes("brokerDerivativeReviewPresetBackupVersion = 1") &&
    derivativeReviewPresetBackup.includes("parseBrokerDerivativeReviewPreset") &&
    derivativeReviewPresetBackup.includes("replaceBrokerDerivativeReviewPresets") &&
    derivativeReviewPresetBackup.includes("conflicts with an existing saved-view identity") &&
    derivativeReviewPresets.includes("replaceBrokerDerivativeReviewPresets") &&
    derivativeReviewPresets.includes("contains duplicate identities"),
  "Saved derivative review-view backup must remain structural-filter-only, conflict-safe, separate from journal backup and unable to persist free-text review-note search."
);

assert(
  derivativeJournal.includes("Broker-linked paper review journal") &&
    derivativeJournal.includes("createBrokerDerivativePaperJournalBackup") &&
    derivativeJournal.includes("importBrokerDerivativePaperJournalBackup") &&
    derivativeJournal.includes("Export full review backup") &&
    derivativeJournal.includes("Restore review backup") &&
    derivativeJournal.includes("full validated derivative review journal") &&
    derivativeJournal.includes("not synced account history"),
  "Durable derivative review must support explicit full-scope validated backup/restore while remaining separate from broker and account history."
);

assert(
  derivativePositions.includes("Simulated derivative positions") &&
    derivativePositions.includes("Broker-linked paper position session") &&
    derivativePositions.includes("readBrokerDerivativePaperPositions") &&
    derivativePositions.includes("not Zerodha positions, fills, orders, margin records") &&
    derivativePositions.includes("Open simulated") &&
    derivativePositions.includes("Closed simulated") &&
    derivativePositions.includes("immutable plan snapshot") &&
    derivativePositions.includes("removeClosedBrokerDerivativePaperPosition"),
  "Broker derivative simulated positions must remain a separate session-only lifecycle, visibly distinct from drafts and durable account history."
);

for (const label of ["Draft plans", "Instruments", "Combined planned risk", "Browser tab"]) {
  assert(drafts.includes(label), `Session summary is missing ${label}.`);
}
assert(drafts.includes("instrumentHref(\"/trader\"") && drafts.includes("draft.expiry") && drafts.includes("draft.strike") && drafts.includes("draft.optionSide"), "Reopen must preserve the exact instrument contract context.");
assert(drafts.includes("visibleDrafts") && drafts.includes("readUnderlying(draft.symbol) !== symbol") && drafts.includes("draft.expiry !== expiry") && drafts.includes("draft.strike !== strike") && drafts.includes("draft.optionSide !== optionSide"), "Session drafts must fail closed to the selected instrument/contract filter.");
assert(drafts.includes("Backup and restore still cover every draft in this tab.") && drafts.includes("exportManualDrafts()"), "Filtering must never silently narrow portable backup scope.");
assert(planner.includes('instrumentHref("/paper-trades", symbol, expiry, "", strike, optionSide)'), "Paper planner must carry its exact supported contract into Paper Trades.");
assert(drafts.includes("exportManualDrafts") && drafts.includes("importManualDrafts") && drafts.includes("manualDraftBackupMaxBytes"), "Portable backups must retain existing validation and size limits.");
assert(drafts.includes("not fills, positions or account performance"), "Session storage must be distinguished from performance history.");
assert(
  planner.includes("saveManualDraftReferenceEvidence") &&
    planner.includes("removeManualDraftReferenceEvidence") &&
    drafts.includes("readManualDraftReferenceEvidence") &&
    drafts.includes("removeManualDraftReferenceEvidence") &&
    drafts.includes("BROKER REFERENCE") &&
    drafts.includes("SESSION EVIDENCE") &&
    drafts.includes("Reference LTP") &&
    drafts.includes("Lot size") &&
    drafts.includes("Tick size") &&
    drafts.includes("not a fill, executable quote") &&
    drafts.includes("not included in draft backup files") &&
    drafts.includes("intentionally excluded from these backups") &&
    drafts.includes("Refresh broker reference") &&
    drafts.includes("Review development Option Chain") &&
    drafts.includes('"/development/trader"') &&
    drafts.includes('"/development/options"') &&
    drafts.includes("this saved value is never treated as current") &&
    draftStyles.includes(".referenceEvidence") &&
    drafts.includes("calculateManualDraftReferenceComparison") &&
    drafts.includes("Plan vs saved reference") &&
    drafts.includes("DESCRIPTIVE ONLY") &&
    drafts.includes("Entry relationship") &&
    drafts.includes("Entry delta") &&
    drafts.includes("Tick distance") &&
    drafts.includes("Planned lots") &&
    drafts.includes("not slippage, execution") &&
    drafts.includes("a recommendation or a") &&
    draftReferenceEvidence.includes("calculateManualDraftReferenceComparison") &&
    draftReferenceEvidence.includes('relation: "above" | "below" | "equal"') &&
    draftStyles.includes(".referenceEvidenceFacts") &&
    draftStyles.includes(".referenceComparison") &&
    draftStyles.includes(".referenceEvidenceActions"),
  "Broker-validated option reference evidence must survive into Paper Trades only as a separate session sidecar, remain visibly non-executional, and stay outside portable draft backups."
);
assert(
  draftReferenceEvidence.includes("nivedge.manual-paper-draft-reference-evidence.v1") &&
    draftReferenceEvidence.includes("optionPaperPlanQuantityAligned") &&
    draftReferenceEvidence.includes("optionPaperPlanPriceAligned") &&
    draftReferenceEvidence.includes("referenceDraftKey") &&
    draftReferenceEvidence.includes("readManualDraftReferenceEvidence") &&
    draftReferenceEvidence.includes("saveManualDraftReferenceEvidence") &&
    draftReferenceEvidence.includes("removeManualDraftReferenceEvidence") &&
    draftReferenceEvidence.includes("return []") &&
    !draftReferenceEvidence.includes("localStorage"),
  "Reference evidence must be validated against exact contract/lot/tick constraints, fail closed on unreadable state, and remain sessionStorage-only."
);

for (const link of ['href="/sign-in"', 'href="/register"', 'href="/markets"', 'href="/security"']) {
  assert(states.includes(link), `Blocked account states must provide a useful ${link} action.`);
}
assert(states.includes("Awaiting verified storage") && states.includes("Broker orders") && states.includes("Not enabled"), "Unavailable persistence must explain each capability honestly.");
assert(detail.includes("All Paper Trades") && detail.includes('workflowHref("/markets")') && detail.includes('workflowHref("/research")') && detail.includes('workflowHref("/trader", "#paper-trade")') && detail.includes("Review supporting research") && detail.includes("Build another paper plan"), "Detail must reconnect the stored instrument/contract identity to Markets, Research and planning.");

for (const css of [pageStyles, draftStyles]) {
  assert(css.includes("@media (max-width:"), "Paper workspace must include a dedicated mobile layout.");
  assert(css.includes(":focus-visible") || draftStyles.includes(":focus-within"), "Paper workspace actions must have visible keyboard focus.");
}
assert(pageStyles.includes("prefers-reduced-motion"), "Paper workspace must respect reduced-motion preferences.");

const combined = [page, drafts, planner, draftReferenceEvidence, brokerPlanner, brokerDrafts, derivativePlanner, derivativeDrafts, derivativePositions, derivativeJournal, derivativeAnalytics, derivativeFilter, derivativeRiskReview, derivativeRiskModel, derivativeReport, derivativeCohorts, derivativeCohortModel, derivativePlanExit, derivativePlanExitModel, derivativeScopeComparison, derivativeScopeComparisonModel, derivativeSavedViewComparison, derivativeSavedViewComparisonModel, derivativeReviewPresets, derivativeReviewPresetBackup, brokerContextBar, states, detail].join("\n");
for (const forbidden of ["live profit", "guaranteed", "risk-free", "sample P&L", "submitOrder(", "supabase."]) {
  assert(!combined.toLowerCase().includes(forbidden.toLowerCase()), `Paper workspace contains unsupported behavior or claim: ${forbidden}`);
}

console.log("Paper Trades workspace tests passed: lifecycle, validated instrument-scoped session drafts, derivative review filters/saved views/peer comparison/portable saved-view backup/analytics/risk normalization/report export/cohorts, durable stored-identity account filtering, contract-aware planner/reopen links, full-scope portable backups, connected detail navigation, focus and mobile behavior verified.");
