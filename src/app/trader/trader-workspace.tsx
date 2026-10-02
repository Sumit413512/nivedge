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

  const opportunitiesRef = useRef<HTMLElement>(null);
  const evidenceRef = useRef<HTMLElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const positionsRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLElement>(null);

  const visibleOpportunities = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return opportunities.filter((opportunity) => {
      const matchesQuery =
        normalizedQuery.length === 0 ||
        opportunity.symbol.toLowerCase().includes(normalizedQuery) ||
        opportunity.market.toLowerCase().includes(normalizedQuery) ||
        opportunity.expert.displayName
          .toLowerCase()
          .includes(normalizedQuery) ||
        opportunity.expert.organizationName
          .toLowerCase()
          .includes(normalizedQuery);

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

  const quantity = numberFromInput(paperQuantity);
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

  const canPreparePaperDraft =
    selected !== null &&
    quantity !== null &&
    entry !== null &&
    stop !== null;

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
    if (!canPreparePaperDraft || !selected) {
      setPaperStatus(
        "Select a published setup and enter valid quantity, intended entry and stop values."
      );
      return;
    }

    setPaperStatus(
      `Paper draft prepared for ${selected.symbol}. This is session-only and has not been sent to any broker.`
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
            Evidence before action.
          </h1>
          <p>
            Inspect published setups, understand what is
            actually evidenced, and test your own plan in
            paper mode before any separate live-broker flow.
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
            <strong>Evidence preview</strong>
            <small>Live execution remains separate</small>
          </div>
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
            placeholder="INFY, NSE, expert…"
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
            Inspect Evidence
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

      <div className={styles.workspaceGrid}>
        <section
          className={styles.opportunityPane}
          ref={opportunitiesRef}
          aria-labelledby="opportunities-title"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>
                What deserves attention
              </p>
              <h2 id="opportunities-title">
                Published setups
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
                ["evidence", "Evidence present"],
                ["expert", "Active expert"],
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
                      onClick={() => {
                        setSelectedVersionId(
                          opportunity.versionId
                        );
                        setPaperStatus(null);
                      }}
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
                        <small>Evidence</small>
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
          aria-label="Selected setup decision workspace"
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

              <div className={styles.decisionNotice}>
                <span>Decision boundary</span>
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
                  Inspect evidence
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
                Decision workspace
              </p>
              <h2>Select a published setup.</h2>
              <p>
                Evidence, source identity and paper controls
                appear here only after a real eligible
                opportunity exists.
              </p>
            </div>
          )}
        </aside>
      </div>

      <section
        className={styles.evidenceSection}
        ref={evidenceRef}
        aria-labelledby="evidence-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>
              Why this setup?
            </p>
            <h2 id="evidence-title">
              Evidence, not unexplained confidence.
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
        ref={paperRef}
        id="paper-trade"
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
                session-local plan. It does not call a broker,
                reserve funds or create a live order.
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
          className={styles.paperPositionsState}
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
        ref={timelineRef}
        aria-labelledby="timeline-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>
              Trader evidence timeline
            </p>
            <h2 id="timeline-title">
              Make the decision path auditable.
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
