"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject
} from "react";

import type { PaperSetupSnapshot } from "@/domain/paper-setup-snapshot";
import { createPaperTradePlan } from "@/domain/paper-trading";
import {
  createPaperSetupSnapshotFromTraderOpportunity
} from "@/modules/trader/paper-setup-snapshot";
import type {
  TraderWorkspaceOpportunityProjection
} from "@/modules/trader/workspace-read-model";
import type { IndianOptionsUnderlying } from "@/domain/options-market-data";
import { brokerQuoteHref, brokerWorkflowHref, type BrokerWorkflowInstrument } from "@/modules/brokers/workflow-context";
import { instrumentHref, type OptionSide } from "@/modules/options/instrument-context";
import type { OptionPaperPlanReference } from "@/modules/options/option-paper-plan-reference";
import { brokerManualDraftSupported } from "@/modules/paper-trading/broker-manual-drafts";
import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { BrokerInstrumentContextBar } from "@/components/broker-instrument-context-bar";
import { WorkflowNavigator } from "@/components/workflow-navigator";
import { TradingViewAdvancedChart } from "@/components/market/tradingview-advanced-chart";
import { resolveTradingViewSymbol } from "@/modules/market-data/tradingview-symbol";
import {
  resolveTraderKeyboardShortcut,
  traderKeyboardShortcutAria,
  traderKeyboardShortcutBindings,
} from "@/modules/trader/keyboard-shortcuts";
import styles from "./trader-workspace.module.css";

const ManualPaperPlan = dynamic(
  () => import("./manual-paper-plan").then((module) => module.ManualPaperPlan)
);
const BrokerManualPaperPlan = dynamic(
  () =>
    import("./broker-manual-paper-plan").then(
      (module) => module.BrokerManualPaperPlan
    )
);

type WorkspaceFilter = "all" | "evidence" | "expert" | "paper" | "saved";

interface TraderWorkspaceProps {
  readonly brokerInstrument?: BrokerWorkflowInstrument;
  readonly symbol?: IndianOptionsUnderlying;
  readonly expiry?: string;
  readonly strike?: number;
  readonly optionSide?: OptionSide;
  readonly initialIdea?: string;
  readonly planningDefaultQuantity?: number;
  readonly opportunities: readonly TraderWorkspaceOpportunityProjection[];
  readonly optionsPath?: "/options" | "/development/options";
  readonly traderPath?: "/trader" | "/development/trader";
  readonly manualPlanReference?: OptionPaperPlanReference;
  readonly verifiedDerivativeLifecycleHref?: string;
}

interface SessionPaperDraft {
  readonly opportunityVersionId: string;
  readonly opportunityVersionNumber: number;
  readonly symbol: string;
  readonly market: string;
  readonly direction: TraderWorkspaceOpportunityProjection["direction"];
  readonly source: string;
  readonly setupSnapshot: PaperSetupSnapshot;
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

function buildPaperTradePlanPreview(
  opportunity: TraderWorkspaceOpportunityProjection | null,
  quantity: number | null,
  entry: number | null,
  stop: number | null,
  target: number | null
) {
  if (
    !opportunity ||
    opportunity.direction === "neutral" ||
    quantity === null ||
    entry === null ||
    stop === null
  ) {
    return null;
  }

  try {
    return createPaperTradePlan({
      opportunityVersionId: opportunity.versionId,
      direction: opportunity.direction,
      quantity,
      intendedEntry: entry,
      stopLoss: stop,
      target
    });
  } catch {
    return null;
  }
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
    return "Enter quantity, entry price and stop loss.";
  }

  if (opportunity.direction === "neutral") {
    return "This setup has no Buy/Sell direction. Select a long or short setup before saving a paper plan.";
  }

  if (entry === stop) {
    return "Entry price and stop loss must be different.";
  }

  if (opportunity.direction === "long" && stop >= entry) {
    return "For a long paper trade, stop loss must be below the entry price.";
  }

  if (
    opportunity.direction === "long" &&
    target !== null &&
    target <= entry
  ) {
    return "For a long paper trade, target must be above the entry price.";
  }

  if (opportunity.direction === "short" && stop <= entry) {
    return "For a short paper trade, stop loss must be above the entry price.";
  }

  if (
    opportunity.direction === "short" &&
    target !== null &&
    target >= entry
  ) {
    return "For a short paper trade, target must be below the entry price.";
  }

  return null;
}

function evidenceCoverageLabel(
  opportunity: TraderWorkspaceOpportunityProjection
): string {
  if (!opportunity.evidence) return "No record details";

  const percentage = Math.round(
    opportunity.evidence.coverageRatio * 100
  );
  return `${percentage}% records available`;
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
  opportunities,
  brokerInstrument,
  symbol,
  expiry,
  strike,
  optionSide,
  initialIdea,
  planningDefaultQuantity,
  optionsPath = "/options",
  traderPath = "/trader",
  manualPlanReference,
  verifiedDerivativeLifecycleHref
}: TraderWorkspaceProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] =
    useState<WorkspaceFilter>("all");
  const [selectedVersionId, setSelectedVersionId] =
    useState<string | null>(
      initialIdea ?? opportunities[0]?.versionId ?? null
    );
  const [savedIdeaIds, setSavedIdeaIds] =
    useState<ReadonlySet<string>>(() => new Set());
  const [paperQuantity, setPaperQuantity] = useState(
    planningDefaultQuantity ? String(planningDefaultQuantity) : ""
  );
  const [paperEntry, setPaperEntry] = useState("");
  const [paperStop, setPaperStop] = useState("");
  const [paperTarget, setPaperTarget] = useState("");
  const [paperNote, setPaperNote] = useState("");
  const [paperStatus, setPaperStatus] =
    useState<string | null>(null);
  const [paperDrafts, setPaperDrafts] =
    useState<readonly SessionPaperDraft[]>([]);

  const searchRef = useRef<HTMLInputElement>(null);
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
        (filter === "saved" &&
          savedIdeaIds.has(opportunity.versionId));

      return matchesQuery && matchesFilter;
    });
  }, [filter, opportunities, query, savedIdeaIds]);

  const selected =
    opportunities.find(
      (opportunity) =>
        opportunity.versionId === selectedVersionId
    ) ?? null;
  const chartInstrument = {
    symbol: selected?.symbol ?? brokerInstrument?.symbol ?? symbol ?? "NIFTY",
    market: selected?.market ?? brokerInstrument?.exchange ?? (symbol ? "NSE" : undefined)
  };
  const tradingViewSymbol = resolveTradingViewSymbol(chartInstrument);
  const chartLabel = selected?.symbol ?? brokerInstrument?.symbol ?? symbol ?? "NIFTY";

  const quantity = positiveIntegerFromInput(paperQuantity);
  const entry = numberFromInput(paperEntry);
  const stop = numberFromInput(paperStop);
  const target = numberFromInput(paperTarget);

  const paperPlanPreview = buildPaperTradePlanPreview(
    selected,
    quantity,
    entry,
    stop,
    target
  );
  const notional = paperPlanPreview?.notional ?? null;
  const riskAmount = paperPlanPreview?.riskAmount ?? null;
  const rewardAmount = paperPlanPreview?.rewardAmount ?? null;
  const riskReward = paperPlanPreview?.riskReward ?? null;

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
    setPaperQuantity(
      draft
        ? String(draft.quantity)
        : planningDefaultQuantity
          ? String(planningDefaultQuantity)
          : ""
    );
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

  function toggleSavedIdea(versionId: string) {
    setSavedIdeaIds((current) => {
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
      selected.direction === "neutral" ||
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

    let validatedPlan;
    try {
      validatedPlan = createPaperTradePlan({
        opportunityVersionId: selected.versionId,
        direction: selected.direction,
        quantity,
        intendedEntry: entry,
        stopLoss: stop,
        target
      });
    } catch {
      setPaperStatus(
        "Check quantity, entry, stop loss and target before saving the paper plan."
      );
      return;
    }

    const preparedAt = new Date().toISOString();
    let setupSnapshot: PaperSetupSnapshot;
    try {
      setupSnapshot =
        createPaperSetupSnapshotFromTraderOpportunity(
          selected,
          preparedAt
        );
    } catch {
      setPaperStatus(
        "This trade setup is no longer valid for a new paper plan. Refresh the setup and try again."
      );
      return;
    }

    const nextDraft: SessionPaperDraft = {
      opportunityVersionId: selected.versionId,
      opportunityVersionNumber: selected.versionNumber,
      symbol: selected.symbol,
      market: selected.market,
      direction: selected.direction,
      source: sourceLabel(selected),
      setupSnapshot,
      quantity: validatedPlan.quantity,
      intendedEntry: validatedPlan.intendedEntry,
      stop: validatedPlan.stopLoss,
      target: validatedPlan.target,
      note: paperNote.trim(),
      notional: validatedPlan.notional,
      riskAmount: validatedPlan.riskAmount,
      rewardAmount: validatedPlan.rewardAmount,
      riskReward: validatedPlan.riskReward,
      preparedAt
    };

    setPaperDrafts((current) => [
      ...current.filter(
        (draft) =>
          draft.opportunityVersionId !== selected.versionId
      ),
      nextDraft
    ]);
    setPaperStatus(
      `Paper plan saved for ${selected.symbol} in this page session. No simulated fill or broker order was created.`
    );
  }

  const scrollTo = useCallback((
    ref: RefObject<HTMLElement | null>
  ) => {
    const section = ref.current;
    if (!section) return;

    section.focus({ preventScroll: true });
    section.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start"
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target =
        event.target instanceof Element
          ? event.target
          : null;
      const editableTarget =
        target !== null &&
        target.closest(
          "input, textarea, select, [contenteditable]:not([contenteditable='false'])"
        ) !== null;

      const action = resolveTraderKeyboardShortcut({
        key: event.key,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        repeat: event.repeat,
        isComposing: event.isComposing,
        defaultPrevented: event.defaultPrevented,
        editableTarget
      });
      if (action === null) return;

      event.preventDefault();

      switch (action) {
        case "focus_search":
          searchRef.current?.focus({ preventScroll: true });
          searchRef.current?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
            block: "center"
          });
          return;
        case "show_trade_ideas":
          setFilter("all");
          scrollTo(opportunitiesRef);
          return;
        case "show_setup_details":
          scrollTo(evidenceRef);
          return;
        case "show_paper_trade":
          scrollTo(paperRef);
          return;
        case "show_paper_positions":
          scrollTo(positionsRef);
          return;
        case "show_journal":
          scrollTo(timelineRef);
          return;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scrollTo]);

  return (
    <div className={styles.workspace}>
      <section
        className={styles.marketHeader}
        aria-labelledby="trader-workspace-title"
      >
        <div className={styles.marketIdentity}>
          <p className={styles.eyebrow}>
            NIVEDGE · Trade
          </p>
          <h1 id="trader-workspace-title">
            Find a trade. Check the risk. Plan it.
          </h1>
          <p>
            Check trade setups, save what you like, and test your own plan
            with paper trading before using a live broker.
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

      {brokerInstrument ? (
        <BrokerInstrumentContextBar instrument={brokerInstrument} current="trader" />
      ) : symbol ? (
        <InstrumentContextBar
          symbol={symbol}
          expiry={expiry}
          strike={strike}
          optionSide={optionSide}
          current="trader"
          optionsPath={optionsPath}
          traderPath={traderPath}
        />
      ) : (
        <WorkflowNavigator current="trader" />
      )}

      <section className={styles.marketDock} aria-label="Market workspace switcher">
        <div className={styles.marketTabs}>
          <Link className={brokerInstrument ? undefined : styles.marketTabActive} href={symbol ? instrumentHref(optionsPath, symbol, expiry, "", strike, optionSide) : optionsPath}>
            <span>Options</span>
            <small>{brokerInstrument ? "Explore" : "Primary"}</small>
          </Link>
          {brokerInstrument ? (
            <Link className={styles.marketTabActive} href={brokerWorkflowHref("/trader", brokerInstrument)}>
              <span>Equity swing</span>
              <small>Broker context</small>
            </Link>
          ) : (
            <button type="button" disabled>
              <span>Equity swing</span>
              <small>Next</small>
            </button>
          )}
          <Link href="/markets/crypto">
            <span>Crypto</span>
            <small>Live spot</small>
          </Link>
          <button type="button" disabled>
            <span>Forex</span>
            <small>Next</small>
          </button>
        </div>
        <div className={styles.connectionShortcut}>
          <span>Broker</span>
          <strong>{brokerInstrument ? brokerInstrument.instrument : "Not connected"}</strong>
          <Link href={brokerInstrument
            ? brokerQuoteHref(brokerInstrument.exchange, brokerInstrument.symbol) ?? "/brokers"
            : "/brokers"}>
            {brokerInstrument ? "Quote & depth →" : "Manage →"}
          </Link>
        </div>
      </section>

      <section
        className={styles.actionBar}
        aria-label="Trader action bar"
      >
        <label className={styles.searchControl}>
          <span>Search symbol or source</span>
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="INFY, expert, registration ID…"
            type="search"
            autoComplete="off"
            aria-keyshortcuts={traderKeyboardShortcutAria("focus_search")}
          />
        </label>

        <div className={styles.quickActions}>
          <button
            className={styles.paperAction}
            type="button"
            aria-keyshortcuts={traderKeyboardShortcutAria("show_paper_trade")}
            onClick={() => scrollTo(paperRef)}
          >
            Paper Trade
          </button>
          <button
            type="button"
            aria-keyshortcuts={traderKeyboardShortcutAria("show_trade_ideas")}
            onClick={() => {
              setFilter("all");
              scrollTo(opportunitiesRef);
            }}
          >
            Trade Ideas
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter("saved");
              scrollTo(opportunitiesRef);
            }}
          >
            Saved Ideas
          </button>
          <button
            type="button"
            aria-keyshortcuts={traderKeyboardShortcutAria("show_setup_details")}
            onClick={() => scrollTo(evidenceRef)}
          >
            Setup details
          </button>
          <button
            type="button"
            aria-keyshortcuts={traderKeyboardShortcutAria("show_paper_positions")}
            onClick={() => scrollTo(positionsRef)}
          >
            Paper positions
          </button>
          <button
            type="button"
            aria-keyshortcuts={traderKeyboardShortcutAria("show_journal")}
            onClick={() => scrollTo(timelineRef)}
          >
            Journal / Timeline
          </button>
        </div>

        <div className={styles.watchlistStatus}>
          <span>Saved Ideas</span>
          <strong>{savedIdeaIds.size}</strong>
          <small>page session only</small>
        </div>

        <div
          className={styles.shortcutGuide}
          aria-label="Trader keyboard shortcuts"
        >
          <span>Desktop shortcuts</span>
          <div>
            {traderKeyboardShortcutBindings.map((binding) => (
              <span key={binding.action}>
                <kbd>{binding.display}</kbd>
                <small>{binding.label}</small>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.chartPanel} aria-labelledby="chart-title">
        <div className={styles.chartHead}>
          <div>
            <p className={styles.eyebrow}>Market chart</p>
            <h2 id="chart-title">{chartLabel}</h2>
          </div>
          <div className={styles.chartMeta}>
            <span>Chart source</span>
            <strong>{tradingViewSymbol ? "TradingView · external data" : "Unsupported instrument"}</strong>
          </div>
        </div>
        <div className={styles.chartBody}>
          {tradingViewSymbol ? (
            <TradingViewAdvancedChart symbol={tradingViewSymbol} label={chartLabel} />
          ) : (
            <div className={styles.chartEmpty} role="status">
              <span aria-hidden="true">↗</span>
              <div>
                <strong>No reviewed external chart mapping for this instrument.</strong>
                <p>
                  NIVEDGE does not guess exchange symbols. Select NIFTY, BANKNIFTY,
                  FINNIFTY, or a reviewed NSE/BSE cash symbol.
                </p>
              </div>
            </div>
          )}
          <aside className={styles.chartSide} aria-label="Instrument context">
            <div>
              <span>Instrument</span>
              <strong>{selected?.symbol ?? brokerInstrument?.symbol ?? symbol ?? "—"}</strong>
            </div>
            <div>
              <span>Market</span>
              <strong>{selected?.market ?? brokerInstrument?.exchange ?? (symbol ? "Indian index options" : "—")}</strong>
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
          tabIndex={-1}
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
            aria-label="Trade idea filters"
          >
            {(
              [
                ["all", "All"],
                ["evidence", "Details available"],
                ["expert", "Expert details"],
                ["paper", "Paper mode"],
                ["saved", "Saved Ideas"]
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
                const isSavedIdea = savedIdeaIds.has(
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
                        Expert idea
                      </span>

                      <span
                        className={
                          isSavedIdea
                            ? styles.watchDotActive
                            : styles.watchDot
                        }
                        aria-label={
                          isSavedIdea
                            ? "Saved idea for this page session"
                            : "Idea is not saved"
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
                  No trade setups match this view.
                </h3>
                <p>
                  NIVEDGE will not show fake calls or made-up prices.
                  Change the filter or check again when real trade setups are available.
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
                  <span>Mode</span>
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
                      Expert details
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
                    Expert details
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
                    <dt>Registration number</dt>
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
                    <dt>Can publish</dt>
                    <dd>
                      {humanizeToken(
                        selected.expert.publicationPermission
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Last checked</dt>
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
                    <dt>Source</dt>
                    <dd>{sourceLabel(selected)}</dd>
                  </div>
                </dl>

                <p className={styles.provenanceBoundary}>
                  Registration and publishing status are background details only.
                  They do not guarantee profit and do not mean NIVEDGE recommends the trade.
                </p>
              </section>

              <div className={styles.decisionNotice}>
                <span>Important</span>
                <p>
                  This is a trade setup, not an order and not a profit promise.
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
                    toggleSavedIdea(selected.versionId)
                  }
                >
                  {savedIdeaIds.has(selected.versionId)
                    ? "Remove saved idea"
                    : "Save idea"}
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
                Source details and paper controls appear here only after a real trade idea is available.
              </p>
            </div>
          )}
        </aside>
      </div>

      <section
        className={styles.evidenceSection}
        id="setup-details"
        ref={evidenceRef}
        tabIndex={-1}
        aria-labelledby="evidence-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>
              Why this setup?
            </p>
            <h2 id="evidence-title">
              Check the details before you trade.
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
              <span>Available records</span>
              <h3>
                {selected?.evidence
                  ? "Source records are available."
                  : "No source records are available."}
              </h3>
              <p>
                {selected?.evidence
                  ? `${selected.evidence.evidencedRecords} of ${selected.evidence.eligibleRecords} records are available. NIVEDGE will not fill missing chart or signal data with guesses.`
                  : "NIVEDGE will not invent price action, volume, momentum or market data when it is not available."}
              </p>
            </div>

            <div className={styles.summaryCard}>
              <span>Where should the trade be stopped?</span>
              <h3>No stop loss supplied.</h3>
              <p>
                No stop loss is supplied with this trade idea. Add your own stop loss in the paper plan below before testing the trade.
              </p>
            </div>

            <div className={styles.summaryCard}>
              <span>Has this setup changed?</span>
              <h3>Cannot be determined yet.</h3>
              <p>
                NIVEDGE needs more saved market data before it can reliably show whether this setup has changed.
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
                    <dt>Available data</dt>
                    <dd>
                      No data is available for this item yet.
                    </dd>
                  </div>
                  <div>
                    <dt>What it means</dt>
                    <dd>Unavailable</dd>
                  </div>
                  <div>
                    <dt>Last updated</dt>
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
                    <dt>Conflict check</dt>
                    <dd>Cannot check yet</dd>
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
        tabIndex={-1}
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

        {symbol && (
          <ManualPaperPlan
            key={[
              symbol,
              expiry ?? "",
              strike ?? "",
              optionSide ?? "",
              manualPlanReference?.observedAt ?? ""
            ].join(":")}
            symbol={symbol}
            planningDefaultQuantity={planningDefaultQuantity}
            expiry={expiry}
            strike={strike}
            optionSide={optionSide}
            reference={manualPlanReference}
            verifiedDerivativeLifecycleHref={verifiedDerivativeLifecycleHref}
          />
        )}
        {brokerInstrument && !selected ? (
          <>
            <div className={styles.brokerPlanNotice} role="status">
              <div>
                <strong>No eligible published setup currently matches {brokerInstrument.instrument}.</strong>
                <p>
                  NIVEDGE will not invent research, direction, entry, stop or target.
                  {brokerManualDraftSupported(brokerInstrument)
                    ? " You can build a separate manual cash hypothesis below using only your own inputs."
                    : " Manual planning is intentionally unavailable for this segment until lot-size and contract metadata are connected."}
                </p>
              </div>
              <Link href={brokerWorkflowHref("/research", brokerInstrument)}>Review matching research</Link>
            </div>
            {brokerManualDraftSupported(brokerInstrument) ? (
              <BrokerManualPaperPlan
                instrument={brokerInstrument}
                planningDefaultQuantity={planningDefaultQuantity}
              />
            ) : null}
          </>
        ) : null}
        {(!brokerInstrument || selected) ? (
          <>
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
                <span>Stop Loss (₹)</span>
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
                  placeholder="Your stop loss"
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
              <span>Trade note</span>
              <textarea
                value={paperNote}
                onChange={(event) =>
                  setPaperNote(event.target.value)
                }
                disabled={!selected}
                rows={4}
                maxLength={800}
                placeholder="Why are you taking this trade? What will make you exit?"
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
              Save paper plan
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
              Paper trade estimate
            </p>
            <dl>
              <div>
                <dt>Trade value</dt>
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
              <p className={styles.eyebrow}>Saved plans</p>
              <h3 id="paper-drafts-title">Paper plans</h3>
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
              These plans stay only in this page session. They use the values you entered and do not create a fill, position or broker order.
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
                      <dt>Stop Loss</dt>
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
                      Saved: {formatTimestamp(draft.preparedAt)}
                    </span>
                    <span>
                      Trade value: {formatInr(draft.notional)}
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
                          `Removed the ${draft.symbol} paper plan. No position or broker order changed.`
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
              <strong>No paper plans saved yet.</strong>
              <p>
                Save a valid long or short paper plan above to see it here. A position will appear only after paper trading records a simulated trade using market data.
              </p>
            </div>
          )}
        </section>
          </>
        ) : null}

        <section
          className={styles.paperPositionsState}
          id="paper-positions"
          ref={positionsRef}
          tabIndex={-1}
          aria-labelledby="paper-positions-title"
        >
          <div>
            <p className={styles.eyebrow}>Open positions</p>
            <h3 id="paper-positions-title">Paper positions</h3>
          </div>
          <div>
            <strong>No paper positions yet.</strong>
            <p>
              Plans created above are planning records, not open positions. Manual browser-tab drafts and page-session setup plans remain separate from positions. A position will appear only after the paper trading engine records a simulated fill.
            </p>
          </div>
        </section>
      </section>

      <section
        className={styles.timelineSection}
        id="journal"
        ref={timelineRef}
        tabIndex={-1}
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
                  <strong>Trade idea published</strong>
                  <p>
                    Saved trade idea version v
                    {selected.versionNumber} became available.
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
                  <strong>Record coverage updated</strong>
                  <p>
                    Available records:{" "}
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
                  <strong>Paper plan saved</strong>
                  <p>
                    Your paper plan was saved for this page session only.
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
                  <strong>Trade idea valid until</strong>
                  <p>
                    This is the time supplied with the trade idea. It is not a guaranteed exit or target time.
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
                  <strong>No timestamps available.</strong>
                  <p>
                    This trade idea does not include publish, record-update or validity times.
                  </p>
                </div>
              </li>
            ) : null}
          </ol>
        ) : (
          <div className={styles.timelineEmpty}>
            Select a setup to see its available timeline.
          </div>
        )}
      </section>

      <footer className={styles.traderFooter}>
        <div>
          <strong>Paper and live stay separate</strong>
          <p>
            Market data, expert ideas, paper trades and broker-confirmed live trades stay separate.
          </p>
        </div>
        <div className={styles.footerLinks}>
          <Link href={symbol ? instrumentHref("/verification", symbol, expiry, "", strike, optionSide) : "/verification"}>How We Check</Link>
          <Link href={symbol ? instrumentHref("/methodology", symbol, expiry, "", strike, optionSide) : "/methodology"}>How It Works</Link>
          <Link href={symbol ? instrumentHref("/opportunities", symbol, expiry, "", strike, optionSide) : "/opportunities"}>
            Trade Ideas
          </Link>
        </div>
      </footer>
    </div>
  );
}
