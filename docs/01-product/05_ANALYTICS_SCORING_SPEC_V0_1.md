# Nivedge Analytics / Scoring Specification — v0.1

Status: Gate 1 working specification
Date: 2026-09-04

## 1. Principle
Nivedge must not compress evidence quality, performance, risk and regulatory verification into one opaque “accuracy” or “probability” number.

The default product representation is a **multi-dimensional evidence scorecard**. Any future composite ranking must be separately versioned, empirically validated, legally reviewed and accompanied by its component values.

## 2. Metric families
### A. Evidence quality
- eligible record count;
- evidenced record count;
- evidence coverage ratio;
- coverage start/end;
- source type distribution;
- missing-period count;
- broker-reconciled ratio;
- external/regulatory verification state.

### B. Sample adequacy
- closed eligible observations;
- active/open observations excluded from realized metrics;
- minimum sample threshold per metric;
- observation concentration by instrument/horizon/regime;
- effective sample warning when one instrument or short period dominates.

### C. Risk / outcome analytics
Internal analytics may calculate, when data is sufficient:
- realized return and net-of-modeled-cost return;
- maximum drawdown;
- downside deviation;
- win/loss distribution;
- average win / average loss;
- payoff ratio;
- profit factor;
- tail loss / worst observation;
- losing streak;
- exposure/concentration;
- holding-period distribution.

Public display is a separate compliance decision. Metric computation does not create permission to advertise that metric.

### D. Execution Reality Delta
Measures how an opportunity assumption differs from execution evidence:
- reference-to-submit delay;
- submit-to-acknowledge latency;
- acknowledge-to-first-fill latency;
- price slippage in absolute value and basis points;
- fill ratio;
- partial-fill duration;
- rejection/cancel rate;
- estimated cost delta;
- intended versus realized quantity.

### E. Stress robustness
- outcome under +slippage scenarios;
- outcome under delayed entry/exit;
- outcome after modeled transaction costs;
- adverse stop fill/gap scenario;
- position-size sensitivity;
- losing-sequence/drawdown stress;
- concentration/correlation stress when data permits.

## 3. Scorecard dimensions
The comparison UI may summarize each dimension into a labelled band only after deterministic thresholds are approved:

1. **Evidence Coverage** — quantity/completeness of eligible source evidence.
2. **Sample Adequacy** — whether the sample supports interpretation.
3. **Execution Robustness** — sensitivity to delay/slippage/fill quality.
4. **Risk Profile** — drawdown/tail/concentration characteristics.
5. **Consistency** — dispersion/regime dependence, not a promise of future persistence.
6. **Recency** — age of the relevant evidence window.
7. **Verification State** — source/broker/Nivedge/external regulatory layers.

Bands must use plain-language labels and methodology popovers. They must never imply investment suitability.

## 4. Evidence coverage calculation
For a defined eligible universe:
`coverage_ratio = evidenced_records / eligible_records`

Rules:
- ratio is null, not 0, when eligibility cannot be determined;
- duplicate source records are deduplicated before counting;
- records failing source-integrity/reconciliation checks are not counted as evidenced;
- the numerator/denominator and window are always stored with the result.

## 5. Versioning
Each metric value references:
- `metric_definition_id`;
- semantic calculation version;
- evidence-set/input hash;
- computation timestamp;
- execution mode (`live`, `paper`, `simulation`, `backtest`);
- verification layers present;
- public-display policy state.

Historical values are not silently recalculated in place. A methodology change creates a new metric run/version.

## 6. Probability / predictive models
No predictive win-probability model is part of MVP.

If introduced later, requirements include:
- clearly defined target/outcome horizon;
- train/validation/test separation;
- time-series leakage controls;
- calibration plots and Brier/log-loss evaluation;
- confidence intervals / sample support;
- out-of-sample regime testing;
- model/version/evidence lineage;
- monitoring for drift;
- explicit statement that model probability is not certainty or personalized advice;
- legal/compliance approval before public or execution-adjacent use.

## 7. Ranking
MVP discovery defaults to transparent filters/sorts such as recency, evidence coverage, sample count and supported risk fields. A single “best expert” score is excluded until the ranking methodology passes bias, gaming, regulatory and statistical review.

## 8. Anti-gaming controls
- do not reward deleting/withdrawing losing historical evidence;
- published opportunity versions remain immutable;
- withdrawn/suspended records remain in internal performance history according to methodology;
- evidence gaps reduce coverage;
- expert self-reported results cannot upgrade broker-verification status;
- suspicious attribution/time-window behavior enters compliance review.
