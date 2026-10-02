"use client";

import Link from "next/link";
import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject
} from "react";

import type {
  TraderWorkspaceOpportunityProjection
} from "@/modules/trader/workspace-read-model";
import styles from "./trader-workspace.module.css";

type WorkspaceFilter = "all" | "evidence" | "expert" | "paper" | "watchlist";

interface TraderWorkspaceProps {
  readonly opportunities: readonly TraderWorkspaceOpportunityProjection[];
}

interface SessionPaperDraft {
  readonly opportunityVersionId: string;
  readonly opportunityVersionNumber: number;
  readonly symbol: string;
  readonly market: string;
  readonly direction: TraderWorkspaceOpportunityProjection["direction"];
  readonly source: string;
  readonly quantity: number;
  readonly intendedEntry: number;
  readonly stop: number;
  readonly target: number | null;
  readonly note: string;
  readonly notional: number;
  readonly riskAmount: number;
  readonly rewardAmount: number | null;
  readonly riskReward: number | null;
  readonly preparedAt: string;
}

const evidenceCategories = [
  "Price Action",
  "Volume / Participation",
  "Trend / Structure",
  "Momentum",
  "Volatility",
  "Relative Strength",
  "Market / Sector Context",
  "Fundamental / Event Context"
] as const;

const marketContext = [
  { label: "NIFTY 50", value: "Unavailable", note: "Market feed not connected" },
  { label: "BANK NIFTY", value: "Unavailable", note: "Market feed not connected" },
  { label: "INDIA VIX", value: "Unavailable", note: "Market feed not connected" }
] as const;

function formatTimestamp(value?: string): string {
  if (!value) return "Timestamp unavailable";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Timestamp unavailable";

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(parsed);
}

function formatInr(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function numberFromInput(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function positiveIntegerFromInput(value: string): number | null {
  const parsed = numberFromInput(value);
  return parsed !== null && Number.isSafeInteger(parsed)
    ? parsed
    : null;
}

function paperPlanValidationIssue(
  opportunity: TraderWorkspaceOpportunityProjection | null,
  quantity: number | null,
  entry: number | null,
  stop: number | null,
  target: number | null
): string | null {
  if (!opportunity) {
    return "Select a published setup before preparing a paper draft.";
  }

  if (quantity === null || entry === null || stop === null) {
    return "Enter a positive whole-number quantity, intended entry and stop/invalidation.";
  }

  if (opportunity.direction === "neutral") {
    return "This setup has no directional trade plan. Select a long or short setup before preparing a paper draft.";
  }

  if (entry === stop) {
    return "Entry and stop/invalidation must be different so simulated risk is greater than zero.";
  }

  if (opportunity.direction === "long" && stop >= entry) {
    return "For a long paper plan, stop/invalidation must be below the intended entry.";
  }

  if (
    opportunity.direction === "long" &&
    target !== null &&
    target <= entry
  ) {
    return "For a long paper plan, an optional target must be above the intended entry.";
  }

  if (opportunity.direction === "short" && stop <= entry) {
    return "For a short paper plan, stop/invalidation must be above the intended entry.";
  }

  if (
    opportunity.direction === "short" &&
    target !== null &&
    target >= entry
  ) {
    return "For a short paper plan, an optional target must be below the intended entry.";
  }

  return null;
}

function evidenceCoverageLabel(
  opportunity: TraderWorkspaceOpportunityProjection
): string {
  if (!opportunity.evidence) return "Insufficient evidence";

  const percentage = Math.round(
    opportunity.evidence.coverageRatio * 100
  );
  return `${percentage}% passport coverage`;
}

function evidenceStateClass(
  opportunity: TraderWorkspaceOpportunityProjection
): string {
  if (!opportunity.evidence) return styles.stateMissing;
  if (
    opportunity.evidence.evidencedRecords <
    opportunity.evidence.eligibleRecords
  ) {
    return styles.stateWarning;
  }
  return styles.stateSupported;
}

function sourceLabel(
  opportunity: TraderWorkspaceOpportunityProjection
): string {
  return opportunity.expert.sourceLabel?.trim() ||
    opportunity.expert.organizationName ||
    opportunity.expert.displayName;
}

function humanizeToken(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function TraderWorkspace({
  opportunities
}: TraderWorkspaceProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] =
    useState<WorkspaceFilter>("all");
  const [selectedVersionId, setSelectedVersionId] =
    useState<string | null>(
      opportunities[0]?.versionId ?? null
    );
  const [watchlist, setWatchlist] =
    useState<ReadonlySet<string>>(() => new Set());
  const [paperQuantity, setPaperQuantity] = useState("");
  const [paperEntry, setPaperEntry] = useState("");
  const [paperStop, setPaperStop] = useState("");
  const [paperTarget, setPaperTarget] = useState("");
  const [paperNote, setPaperNote] = useState("");
  const [paperStatus, setPaperStatus] =
    useState<string | null>(null);
  const [paperDrafts, setPaperDrafts] =
    useState<readonly SessionPaperDraft[]>([]);

  const opportunitiesRef = useRef<HTMLElement>(null);
  const evidenceRef = useRef<HTMLElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const positionsRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLElement>(null);

  const visibleOpportunities = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return opportunities.filter((opportunity) => {
      const expertSearchFields = [
        opportunity.expert.displayName,
        opportunity.expert.organizationName,
        opportunity.expert.legalName,
        opportunity.expert.registrationNumber,
        opportunity.expert.sourceLabel ?? ""
      ];

      const matchesQuery =
        normalizedQuery.length === 0 ||
        opportunity.symbol.toLowerCase().includes(normalizedQuery) ||
        opportunity.market.toLowerCase().includes(normalizedQuery) ||
        expertSearchFields.some((value) =>
          value.toLowerCase().includes(normalizedQuery)
        );

      const matchesFilter =
        filter === "all" ||
        (filter === "evidence" &&
          opportunity.evidence !== null) ||
        (filter === "expert" &&
          opportunity.expert.registrationStatus === "active") ||
        (filter === "paper" &&
          opportunity.executionMode === "paper") ||
        (filter === "watchlist" &&
          watchlist.has(opportunity.versionId));

      return matchesQuery && matchesFilter;
    });
  }, [filter, opportunities, query, watchlist]);

  const selected =
    opportunities.find(
      (opportunity) =>
        opportunity.versionId === selectedVersionId
    ) ?? null;

  const quantity = positiveIntegerFromInput(paperQuantity);
  const entry = numberFromInput(paperEntry);
  const stop = numberFromInput(paperStop);
  const target = numberFromInput(paperTarget);

  const notional =
    quantity !== null && entry !== null
      ? quantity * entry
      : null;
  const riskAmount =
    quantity !== null &&
    entry !== null &&
    stop !== null
      ? Math.abs(entry - stop) * quantity
      : null;
  const rewardAmount =
    quantity !== null &&
    entry !== null &&
    target !== null
      ? Math.abs(target - entry) * quantity
      : null;
  const riskReward =
    riskAmount !== null &&
    rewardAmount !== null &&
    riskAmount > 0
      ? rewardAmount / riskAmount
      : null;

  const paperPlanIssue = paperPlanValidationIssue(
    selected,
    quantity,
    entry,
    stop,
    target
  );
  const hasPaperPlanInput =
    paperQuantity.trim().length > 0 ||
    paperEntry.trim().length > 0 ||
    paperStop.trim().length > 0 ||
    paperTarget.trim().length > 0;
  const canPreparePaperDraft = paperPlanIssue === null;
  const selectedPaperDraft =
    selected === null
      ? null
      : paperDrafts.find(
          (draft) =>
            draft.opportunityVersionId === selected.versionId
        ) ?? null;

  function loadPaperDraftInputs(
    draft: SessionPaperDraft | null
  ) {
    setPaperQuantity(draft ? String(draft.quantity) : "");
    setPaperEntry(draft ? String(draft.intendedEntry) : "");
    setPaperStop(draft ? String(draft.stop) : "");
    setPaperTarget(
      draft?.target !== null && draft?.target !== undefined
        ? String(draft.target)
        : ""
    );
    setPaperNote(draft?.note ?? "");
  }

  function selectOpportunity(versionId: string) {
    const existingDraft =
      paperDrafts.find(
        (draft) =>
          draft.opportunityVersionId === versionId
      ) ?? null;

    setSelectedVersionId(versionId);
    loadPaperDraftInputs(existingDraft);
    setPaperStatus(null);
  }

  function toggleWatchlist(versionId: string) {
    setWatchlist((current) => {
      const next = new Set(current);
      if (next.has(versionId)) {
        next.delete(versionId);
      } else {
        next.add(versionId);
      }
      return next;
    });
  }

  function handlePaperDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !selected ||
      quantity === null ||
      entry === null ||
      stop === null ||
      paperPlanIssue !== null
    ) {
      setPaperStatus(
        paperPlanIssue ??
          "Enter a valid simulated paper plan before saving the draft."
      );
      return;
    }

    const nextRewardAmount =
      target !== null
        ? Math.abs(target - entry) * quantity
        : null;
    const nextRiskAmount =
      Math.abs(entry - stop) * quantity;
    const nextRiskReward =
      nextRewardAmount !== null && nextRiskAmount > 0
        ? nextRewardAmount / nextRiskAmount
        : null;

    const nextDraft: SessionPaperDraft = {
      opportunityVersionId: selected.versionId,
      opportunityVersionNumber: selected.versionNumber,
      symbol: selected.symbol,
      market: selected.market,
      direction: selected.direction,
      source: sourceLabel(selected),
      quantity,
      intendedEntry: entry,
      stop,
      target,
      note: paperNote.trim(),
      notional: quantity * entry,
      riskAmount: nextRiskAmount,
      rewardAmount: nextRewardAmount,
      riskReward: nextRiskReward,
      preparedAt: new Date().toISOString()
    };

    setPaperDrafts((current) => [
      ...current.filter(
        (draft) =>
          draft.opportunityVersionId !== selected.versionId
      ),
      nextDraft
    ]);
    setPaperStatus(
      `Paper draft saved for ${selected.symbol} in this page session. No simulated fill or broker order was created.`
    );
  }

  function scrollTo(
    ref: RefObject<HTMLElement | null>
  ) {
    ref.current?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  return (
    <div className={styles.workspace}>
      <section
        className={styles.marketHeader}
        aria-labelledby="trader-workspace-title"
      >
        <div className={styles.marketIdentity}>
          <p className={styles.eyebrow}>
            NIVEDGE · Trader workspace
          </p>
          <h1 id="trader-workspace-title">
            A cleaner way to track your next trade.
          </h1>
          <p>
            Scan published setups, open the details you need, and
            test your own plan in paper mode before any separate
            live-broker flow.
          </p>
        </div>

        <div
          className={styles.marketGrid}
          aria-label="Indian market context"
        >
          {marketContext.map((item) => (
            <div className={styles.marketTile} key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </div>
          ))}
          <div className={styles.marketTile}>
            <span>Market session</span>
            <strong>Unavailable</strong>
            <small>Session source not connected</small>
          </div>
          <div className={styles.marketTile}>
            <span>Last refresh</span>
            <strong>Not available</strong>
            <small>No trader market feed is active</small>
          </div>
          <div className={styles.marketTile}>
            <span>Mode</span>
            <strong>Paper-first</strong>
            <small>Broker execution remains separate</small>
          </div>
        </div>
      </section>

      <section className={styles.marketDock} aria-label="Market workspace switcher">
        <div className={styles.marketTabs}>
          <Link className={styles.marketTabActive} href="/options">
            <span>Options</span>
            <small>Primary</small>
          </Link>
          <button type="button" disabled>
            <span>Equity swing</span>
            <small>Next</small>
          </button>
          <button type="button" disabled>
            <span>Crypto</span>
            <small>Next</small>
          </button>
          <button type="button" disabled>
            <span>Forex</span>
            <small>Next</small>
          </button>
        </div>
        <div className={styles.connectionShortcut}>
          <span>Broker</span>
          <strong>Not connected</strong>
          <Link href="/brokers">Manage →</Link>
        </div>
      </section>

      <section
        className={styles.actionBar}
        aria-label="Trader action bar"
      >
        <label className={styles.searchControl}>
          <span>Search symbol or source</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="INFY, expert, registration ID…"
            type="search"
            autoComplete="off"
          />
        </label>

        <div className={styles.quickActions}>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              scrollTo(opportunitiesRef);
            }}
          >
            Opportunities
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter("watchlist");
              scrollTo(opportunitiesRef);
            }}
          >
            Watchlist
          </button>
          <button
            type="button"
            onClick={() => scrollTo(evidenceRef)}
          >
            Setup details
          </button>
          <button
            className={styles.paperAction}
            type="button"
            onClick={() => scrollTo(paperRef)}
          >
            Paper Trade
          </button>
          <button
            type="button"
            onClick={() => scrollTo(positionsRef)}
          >
            Paper positions
          </button>
          <button
            type="button"
            onClick={() => scrollTo(timelineRef)}
          >
            Journal / Timeline
          </button>
        </div>

        <div className={styles.watchlistStatus}>
          <span>Watchlist</span>
          <strong>{watchlist.size}</strong>
          <small>session only</small>
        </div>
      </section>

      <section className={styles.chartPanel} aria-labelledby="chart-title">
        <div className={styles.chartHead}>
          <div>
            <p className={styles.eyebrow}>Chart</p>
            <h2 id="chart-title">
              {selected ? selected.symbol : "No instrument selected"}
            </h2>
          </div>
          <div className={styles.chartMeta}>
            <span>Price feed</span>
            <strong>Unavailable</strong>
          </div>
        </div>
        <div className={styles.chartBody}>
          <div className={styles.chartEmpty} role="status">
            <span aria-hidden="true">↗</span>
            <div>
              <strong>Chart data is not connected yet.</strong>
              <p>
                NIVEDGE will render price candles, volume and option context here
                only after an approved market-data source is connected. No sample
                chart is shown on production routes.
              </p>
            </div>
          </div>
          <aside className={styles.chartSide} aria-label="Instrument context">
            <div>
              <span>Instrument</span>
              <strong>{selected?.symbol ?? "—"}</strong>
            </div>
            <div>
              <span>Market</span>
              <strong>{selected?.market ?? "—"}</strong>
            </div>
            <div>
              <span>Direction</span>
              <strong>{selected?.direction ?? "—"}</strong>
            </div>
            <div>
              <span>Mode</span>
              <strong>Paper</strong>
            </div>
          </aside>
        </div>
      </section>

      <div className={styles.workspaceGrid}>
        <section
          className={styles.opportunityPane}
          id="setups"
          ref={opportunitiesRef}
          aria-labelledby="opportunities-title"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>
                Market shortlist
              </p>
              <h2 id="opportunities-title">
                Trade setups
              </h2>
            </div>
            <span className={styles.countBadge}>
              {visibleOpportunities.length} visible
            </span>
          </div>

          <div
            className={styles.filters}
            aria-label="Opportunity filters"
          >
            {(
              [
                ["all", "All"],
                ["evidence", "Details available"],
                ["expert", "Expert source"],
                ["paper", "Paper mode"],
                ["watchlist", "Watchlist"]
              ] as const
            ).map(([value, label]) => (
              <button
                className={
                  filter === value
                    ? styles.filterActive
                    : undefined
                }
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
              >
                {label}
              </button>
            ))}
          </div>

          {visibleOpportunities.length > 0 ? (
            <ol className={styles.opportunityList}>
              {visibleOpportunities.map((opportunity) => {
                const isSelected =
                  selected?.versionId ===
                  opportunity.versionId;
                const isWatched = watchlist.has(
                  opportunity.versionId
                );

                return (
                  <li key={opportunity.versionId}>
                    <button
                      className={
                        isSelected
                          ? styles.opportunitySelected
                          : styles.opportunityButton
                      }
                      type="button"
                      onClick={() =>
                        selectOpportunity(opportunity.versionId)
                      }
                    >
                      <span className={styles.symbolBlock}>
                        <strong>{opportunity.symbol}</strong>
                        <small>
                          {opportunity.market} · v
                          {opportunity.versionNumber}
                        </small>
                      </span>

                      <span
                        className={styles.direction}
                        data-direction={opportunity.direction}
                      >
                        {opportunity.direction}
                      </span>

                      <span className={styles.rowDatum}>
                        <small>Reference price</small>
                        <strong>Unavailable</strong>
                      </span>

                      <span className={styles.rowDatum}>
                        <small>Coverage</small>
                        <strong>
                          {evidenceCoverageLabel(opportunity)}
                        </strong>
                      </span>

                      <span className={styles.rowDatum}>
                        <small>Published</small>
                        <strong>
                          {formatTimestamp(
                            opportunity.publishedAt
                          )}
                        </strong>
                      </span>

                      <span
                        className={styles.provenanceBadge}
                      >
                        Expert-originated
                      </span>

                      <span
                        className={
                          isWatched
                            ? styles.watchDotActive
                            : styles.watchDot
                        }
                        aria-label={
                          isWatched
                            ? "Saved to session watchlist"
                            : "Not in session watchlist"
                        }
                      />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div
              className={styles.emptyState}
              role="status"
              aria-live="polite"
            >
              <span>00</span>
              <div>
                <h3>
                  No published setups match this view.
                </h3>
                <p>
                  NIVEDGE will not fill the workspace with
                  sample calls or synthetic market prices.
                  Change the filter, or wait for eligible
                  published records from the controlled read
                  model.
                </p>
              </div>
            </div>
          )}
        </section>

        <aside
          className={styles.decisionPane}
          aria-label="Selected setup workspace"
        >
          {selected ? (
            <>
              <div className={styles.selectedTopline}>
                <div>
                  <p className={styles.eyebrow}>
                    Selected setup
                  </p>
                  <h2>
                    {selected.symbol}
                    <span>{selected.market}</span>
                  </h2>
                </div>
                <span
                  className={styles.directionPill}
                  data-direction={selected.direction}
                >
                  {selected.direction}
                </span>
              </div>

              <div className={styles.decisionFacts}>
                <div>
                  <span>Source</span>
                  <strong>{sourceLabel(selected)}</strong>
                </div>
                <div>
                  <span>Published</span>
                  <strong>
                    {formatTimestamp(selected.publishedAt)}
                  </strong>
                </div>
                <div>
                  <span>Valid until</span>
                  <strong>
                    {formatTimestamp(selected.validUntil)}
                  </strong>
                </div>
                <div>
                  <span>Execution mode</span>
                  <strong>{selected.executionMode}</strong>
                </div>
              </div>

              <section
                className={styles.provenancePanel}
                aria-labelledby="expert-provenance-title"
              >
                <div className={styles.provenanceHead}>
                  <div>
                    <p className={styles.eyebrow}>
                      Expert provenance
                    </p>
                    <h3 id="expert-provenance-title">
                      {selected.expert.displayName}
                    </h3>
                    <p>
                      {selected.expert.organizationName}
                    </p>
                  </div>
                  <Link
                    className={styles.provenanceLink}
                    href={`/experts/${selected.expert.publicSlug}`}
                  >
                    Evidence passport
                  </Link>
                </div>

                <dl className={styles.provenanceFacts}>
                  <div>
                    <dt>Registered / legal name</dt>
                    <dd>{selected.expert.legalName}</dd>
                  </div>
                  <div>
                    <dt>Registration type</dt>
                    <dd>
                      {humanizeToken(
                        selected.expert.registrationType
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Registration identifier</dt>
                    <dd>
                      {selected.expert.registrationNumber}
                    </dd>
                  </div>
                  <div>
                    <dt>Registration status</dt>
                    <dd>
                      {humanizeToken(
                        selected.expert.registrationStatus
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Publication permission</dt>
                    <dd>
                      {humanizeToken(
                        selected.expert.publicationPermission
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Last verified</dt>
                    <dd>
                      {formatTimestamp(
                        selected.expert
                          .registrationLastVerifiedAt
                      )}
                    </dd>
                  </div>
                  {selected.expert.registrationValidFrom ? (
                    <div>
                      <dt>Registration valid from</dt>
                      <dd>
                        {selected.expert.registrationValidFrom}
                      </dd>
                    </div>
                  ) : null}
                  {selected.expert.registrationValidUntil ? (
                    <div>
                      <dt>Registration valid until</dt>
                      <dd>
                        {selected.expert.registrationValidUntil}
                      </dd>
                    </div>
                  ) : null}
                  <div className={styles.provenanceSource}>
                    <dt>Source label</dt>
                    <dd>{sourceLabel(selected)}</dd>
                  </div>
                </dl>

                <p className={styles.provenanceBoundary}>
                  Regulatory identity and publication
                  permission are provenance context. They are
                  not performance evidence, a guarantee, or a
                  NIVEDGE endorsement of the trade outcome.
                </p>
              </section>

              <div className={styles.decisionNotice}>
                <span>Important</span>
                <p>
                  This is a published research setup. It is
                  not an order and not a promise of outcome.
                </p>
              </div>

              <div className={styles.decisionActions}>
                <button
                  type="button"
                  onClick={() => scrollTo(evidenceRef)}
                >
                  Setup details
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toggleWatchlist(selected.versionId)
                  }
                >
                  {watchlist.has(selected.versionId)
                    ? "Remove from watchlist"
                    : "Add to watchlist"}
                </button>
                <button
                  className={styles.paperAction}
                  type="button"
                  onClick={() => scrollTo(paperRef)}
                >
                  Start paper plan
                </button>
                <Link
                  href={`/opportunities/${selected.versionId}`}
                >
                  Open full record
                </Link>
              </div>
            </>
          ) : (
            <div className={styles.noSelection}>
              <p className={styles.eyebrow}>
                Setup workspace
              </p>
              <h2>Select a published setup.</h2>
              <p>
                Source details and paper controls
                appear here only after a real eligible
                opportunity exists.
              </p>
            </div>
          )}
        </aside>
      </div>

      <section
        className={styles.evidenceSection}
        id="setup-details"
        ref={evidenceRef}
        aria-labelledby="evidence-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>
              Why this setup?
            </p>
            <h2 id="evidence-title">
              What is actually available for this setup.
            </h2>
          </div>
          {selected ? (
            <span
              className={`${styles.evidenceState} ${evidenceStateClass(
                selected
              )}`}
            >
              {evidenceCoverageLabel(selected)}
            </span>
          ) : (
            <span
              className={`${styles.evidenceState} ${styles.stateMissing}`}
            >
              No setup selected
            </span>
          )}
        </div>

        <div className={styles.evidenceLayout}>
          <div className={styles.evidenceSummary}>
            <div className={styles.summaryCard}>
              <span>Observed evidence</span>
              <h3>
                {selected?.evidence
                  ? "Passport-level evidence is available."
                  : "No evidence passport is available."}
              </h3>
              <p>
                {selected?.evidence
                  ? `${selected.evidence.evidencedRecords} of ${selected.evidence.eligibleRecords} eligible records are evidenced in the current passport. Signal-level facts are not exposed by this public projection, so NIVEDGE will not generate a technical thesis from missing inputs.`
                  : "NIVEDGE will not invent price action, volume, momentum, market context or a thesis when the controlled read model does not provide them."}
              </p>
            </div>

            <div className={styles.summaryCard}>
              <span>What would invalidate this?</span>
              <h3>Not supplied in current projection.</h3>
              <p>
                No stop/invalidation level is present in the
                current published opportunity contract. Add
                your own value only inside the simulated
                paper-plan form below; it is not treated as
                expert or NIVEDGE evidence.
              </p>
            </div>

            <div className={styles.summaryCard}>
              <span>Evidence changed since discovery</span>
              <h3>Cannot be determined yet.</h3>
              <p>
                A material-change indicator requires
                versioned signal-level evidence snapshots.
                The current public read model exposes only
                passport coverage and calculation timing.
              </p>
            </div>
          </div>

          <div className={styles.evidenceMatrix}>
            {evidenceCategories.map((category) => (
              <article key={category}>
                <div className={styles.evidenceRowHead}>
                  <h3>{category}</h3>
                  <span className={styles.missingBadge}>
                    Insufficient
                  </span>
                </div>
                <dl>
                  <div>
                    <dt>Observed fact</dt>
                    <dd>
                      Signal-level fact not present in the
                      current trader projection.
                    </dd>
                  </div>
                  <div>
                    <dt>Implication</dt>
                    <dd>Unavailable</dd>
                  </div>
                  <div>
                    <dt>Freshness</dt>
                    <dd>
                      {formatTimestamp(
                        selected?.evidence?.calculatedAt
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Source</dt>
                    <dd>
                      {selected
                        ? sourceLabel(selected)
                        : "No setup selected"}
                    </dd>
                  </div>
                  <div>
                    <dt>Contradiction</dt>
                    <dd>Not assessable</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className={styles.paperSection}
        id="paper-trade"
        ref={paperRef}
        aria-labelledby="paper-title"
      >
        <div className={styles.paperBanner}>
          <div>
            <p className={styles.eyebrow}>Safest next action</p>
            <h2 id="paper-title">Paper trade the idea.</h2>
          </div>
          <strong>
            PAPER / SIMULATED — NO BROKER EXECUTION
          </strong>
        </div>

        <div className={styles.paperGrid}>
          <form
            className={styles.paperForm}
            onSubmit={handlePaperDraft}
          >
            <div className={styles.formIntro}>
              <h3>
                {selected
                  ? `${selected.symbol} paper plan`
                  : "Select a setup first"}
              </h3>
              <p>
                Values entered here are your simulated plan.
                They are not market facts, expert levels or
                broker-confirmed prices.
              </p>
            </div>

            <div className={styles.formFields}>
              <label>
                <span>Quantity</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={paperQuantity}
                  onChange={(event) =>
                    setPaperQuantity(event.target.value)
                  }
                  disabled={!selected}
                  placeholder="e.g. 10"
                />
              </label>
              <label>
                <span>Intended entry (₹)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.05"
                  value={paperEntry}
                  onChange={(event) =>
                    setPaperEntry(event.target.value)
                  }
                  disabled={!selected}
                  placeholder="Your simulated entry"
                />
              </label>
              <label>
                <span>Stop / invalidation (₹)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.05"
                  value={paperStop}
                  onChange={(event) =>
                    setPaperStop(event.target.value)
                  }
                  disabled={!selected}
                  placeholder="Your invalidation"
                />
              </label>
              <label>
                <span>Target (₹)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.05"
                  value={paperTarget}
                  onChange={(event) =>
                    setPaperTarget(event.target.value)
                  }
                  disabled={!selected}
                  placeholder="Optional target"
                />
              </label>
            </div>

            {selected &&
            hasPaperPlanInput &&
            paperPlanIssue ? (
              <p
                className={styles.paperValidation}
                role="status"
                aria-live="polite"
              >
                {paperPlanIssue}
              </p>
            ) : null}

            <label className={styles.noteField}>
              <span>Paper thesis / journal note</span>
              <textarea
                value={paperNote}
                onChange={(event) =>
                  setPaperNote(event.target.value)
                }
                disabled={!selected}
                rows={4}
                maxLength={800}
                placeholder="What are you testing, and what would prove you wrong?"
              />
            </label>

            <div className={styles.paperConsent}>
              <span aria-hidden="true">✓</span>
              <p>
                This form prepares only a simulated,
                page-session plan. It does not call a broker,
                reserve funds, create a simulated fill or
                create a live order.
              </p>
            </div>

            <button
              className={styles.prepareButton}
              type="submit"
              disabled={!canPreparePaperDraft}
            >
              Prepare paper draft
            </button>

            {paperStatus ? (
              <p className={styles.formStatus} role="status">
                {paperStatus}
              </p>
            ) : null}
          </form>

          <aside
            className={styles.riskPreview}
            aria-label="Paper trade risk preview"
          >
            <p className={styles.eyebrow}>
              Simulated exposure
            </p>
            <dl>
              <div>
                <dt>Notional</dt>
                <dd>{formatInr(notional)}</dd>
              </div>
              <div>
                <dt>Approx. risk</dt>
                <dd>{formatInr(riskAmount)}</dd>
              </div>
              <div>
                <dt>Approx. reward</dt>
                <dd>{formatInr(rewardAmount)}</dd>
              </div>
              <div>
                <dt>Risk / reward</dt>
                <dd>
                  {riskReward !== null
                    ? `1 : ${riskReward.toFixed(2)}`
                    : "—"}
                </dd>
              </div>
            </dl>
            <div className={styles.riskNote}>
              Calculated only from values you entered. No
              slippage, charges, fills or live market price
              are assumed.
            </div>
          </aside>
        </div>

        <section
          className={styles.paperDraftReview}
          aria-labelledby="paper-drafts-title"
        >
          <div className={styles.paperDraftHeader}>
            <div>
              <p className={styles.eyebrow}>Session review</p>
              <h3 id="paper-drafts-title">Paper drafts</h3>
            </div>
            <span className={styles.countBadge}>
              {paperDrafts.length} saved
            </span>
          </div>

          <div className={styles.paperDraftBoundary}>
            <strong>
              PLAN ONLY — NO SIMULATED FILL / NO BROKER EXECUTION
            </strong>
            <p>
              These drafts exist only in the current page session. They use
              your entered values and remain separate from market evidence,
              paper-engine fills and broker-confirmed execution.
            </p>
          </div>

          {paperDrafts.length > 0 ? (
            <ol className={styles.paperDraftList}>
              {paperDrafts.map((draft) => (
                <li
                  className={styles.paperDraftCard}
                  key={draft.opportunityVersionId}
                >
                  <div className={styles.paperDraftTopline}>
                    <div>
                      <strong>{draft.symbol}</strong>
                      <span>
                        {draft.market} · v
                        {draft.opportunityVersionNumber} ·{" "}
                        {draft.direction}
                      </span>
                    </div>
                    <span className={styles.paperDraftBadge}>
                      Draft only
                    </span>
                  </div>

                  <dl className={styles.paperDraftFacts}>
                    <div>
                      <dt>Quantity</dt>
                      <dd>{draft.quantity}</dd>
                    </div>
                    <div>
                      <dt>Intended entry</dt>
                      <dd>{formatInr(draft.intendedEntry)}</dd>
                    </div>
                    <div>
                      <dt>Stop / invalidation</dt>
                      <dd>{formatInr(draft.stop)}</dd>
                    </div>
                    <div>
                      <dt>Target</dt>
                      <dd>{formatInr(draft.target)}</dd>
                    </div>
                    <div>
                      <dt>Approx. risk</dt>
                      <dd>{formatInr(draft.riskAmount)}</dd>
                    </div>
                    <div>
                      <dt>Risk / reward</dt>
                      <dd>
                        {draft.riskReward !== null
                          ? `1 : ${draft.riskReward.toFixed(2)}`
                          : "—"}
                      </dd>
                    </div>
                  </dl>

                  <div className={styles.paperDraftMeta}>
                    <span>Source: {draft.source}</span>
                    <span>
                      Prepared: {formatTimestamp(draft.preparedAt)}
                    </span>
                    <span>
                      Notional: {formatInr(draft.notional)}
                    </span>
                  </div>

                  {draft.note ? (
                    <p className={styles.paperDraftNote}>
                      {draft.note}
                    </p>
                  ) : (
                    <p className={styles.paperDraftNoteMuted}>
                      No journal note added.
                    </p>
                  )}

                  <div className={styles.paperDraftActions}>
                    <button
                      type="button"
                      onClick={() => {
                        selectOpportunity(
                          draft.opportunityVersionId
                        );
                        scrollTo(evidenceRef);
                      }}
                    >
                      Review setup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        selectOpportunity(
                          draft.opportunityVersionId
                        );
                        scrollTo(paperRef);
                      }}
                    >
                      Edit plan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaperDrafts((current) =>
                          current.filter(
                            (candidate) =>
                              candidate.opportunityVersionId !==
                              draft.opportunityVersionId
                          )
                        );
                        if (
                          selectedVersionId ===
                          draft.opportunityVersionId
                        ) {
                          loadPaperDraftInputs(null);
                        }
                        setPaperStatus(
                          `Removed the ${draft.symbol} session paper draft. No broker or paper-engine state changed.`
                        );
                      }}
                    >
                      Remove draft
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div
              className={styles.paperDraftEmpty}
              role="status"
              aria-live="polite"
            >
              <strong>No session paper drafts yet.</strong>
              <p>
                Prepare a valid long/short paper plan above to review it here.
                NIVEDGE will not create a position until a future paper engine
                records simulation evidence with market-data provenance.
              </p>
            </div>
          )}
        </section>

        <section
          className={styles.paperPositionsState}
          id="paper-positions"
          ref={positionsRef}
          aria-labelledby="paper-positions-title"
        >
          <div>
            <p className={styles.eyebrow}>Open positions</p>
            <h3 id="paper-positions-title">Paper positions</h3>
          </div>
          <div>
            <strong>No persisted paper positions in this preview.</strong>
            <p>
              Paper drafts created above remain session-local and are not
              treated as fills or open positions. A position can exist only
              after a future paper engine records simulated execution evidence
              with market-data provenance.
            </p>
          </div>
        </section>
      </section>

      <section
        className={styles.timelineSection}
        id="journal"
        ref={timelineRef}
        aria-labelledby="timeline-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>
              Trade timeline
            </p>
            <h2 id="timeline-title">
              Keep the trade history clear.
            </h2>
          </div>
        </div>

        {selected ? (
          <ol className={styles.timeline}>
            {selected.publishedAt ? (
              <li>
                <time dateTime={selected.publishedAt}>
                  {formatTimestamp(selected.publishedAt)}
                </time>
                <div>
                  <strong>Published setup</strong>
                  <p>
                    Immutable opportunity version v
                    {selected.versionNumber} became
                    available in the controlled read model.
                  </p>
                </div>
              </li>
            ) : null}

            {selected.evidence?.calculatedAt ? (
              <li>
                <time
                  dateTime={selected.evidence.calculatedAt}
                >
                  {formatTimestamp(
                    selected.evidence.calculatedAt
                  )}
                </time>
                <div>
                  <strong>Evidence passport calculated</strong>
                  <p>
                    Coverage recorded as{" "}
                    {evidenceCoverageLabel(selected)}. This
                    event does not imply a fill or live order.
                  </p>
                </div>
              </li>
            ) : null}

            {selectedPaperDraft ? (
              <li>
                <time dateTime={selectedPaperDraft.preparedAt}>
                  {formatTimestamp(selectedPaperDraft.preparedAt)}
                </time>
                <div>
                  <strong>Session paper draft prepared</strong>
                  <p>
                    Your simulated plan was saved for this page session only.
                    No market price, simulated fill, broker order or position
                    was created by this event.
                  </p>
                </div>
              </li>
            ) : null}

            {selected.validUntil ? (
              <li>
                <time dateTime={selected.validUntil}>
                  {formatTimestamp(selected.validUntil)}
                </time>
                <div>
                  <strong>Published validity boundary</strong>
                  <p>
                    The opportunity record supplies this
                    validity timestamp. It is not a guaranteed
                    exit or target time.
                  </p>
                </div>
              </li>
            ) : null}

            {!selected.publishedAt &&
            !selected.evidence?.calculatedAt &&
            !selected.validUntil ? (
              <li>
                <span>—</span>
                <div>
                  <strong>No auditable timestamps.</strong>
                  <p>
                    The current record does not expose
                    publish, evidence-calculation or validity
                    timestamps.
                  </p>
                </div>
              </li>
            ) : null}
          </ol>
        ) : (
          <div className={styles.timelineEmpty}>
            Select a setup to inspect its available timeline
            evidence.
          </div>
        )}
      </section>

      <footer className={styles.traderFooter}>
        <div>
          <strong>NIVEDGE trader boundary</strong>
          <p>
            Market evidence, platform analysis, expert
            publication, paper simulation and broker-confirmed
            execution remain separate states.
          </p>
        </div>
        <div className={styles.footerLinks}>
          <Link href="/verification">Verification model</Link>
          <Link href="/methodology">Methodology</Link>
          <Link href="/opportunities">
            Published opportunity ledger
          </Link>
        </div>
      </footer>
    </div>
  );
}
