# Nivedge Responsive Flow Specifications v0.1

Reference frames: 390 mobile, 768 tablet, 1440 desktop, 1728 wide. Flows are fluid; frames are QA anchors.

## Flow A — Discover -> Compare -> Expert evidence
Desktop: directory/filter rail or compact filter bar; sortable evidence dimensions; compare tray; expert detail opens full page.
Mobile: filters in accessible sheet/page, single-column expert summaries, compare selection persists, comparison uses horizontally scrollable table with pinned identity/metric labels.
Critical states: no approved experts, no filter matches, incomplete evidence, registration review pending.

## Flow B — Expert -> Opportunity -> Evidence passport
Order of information: expert/regulatory identity -> opportunity lifecycle/version -> thesis/context -> evidence provenance -> risk -> performance dimensions -> methodology/disclosures -> follow actions.
Mobile live/paper actions may become a bottom action bar only after risk/provenance context has been viewed; bar must not obscure disclosures.

## Flow C — Stress test
Step 1 choose opportunity/version. Step 2 review default assumptions with visible source. Step 3 adjust allowed slippage/fees/latency/scenario inputs. Step 4 run. Step 5 inspect scenario comparison + methodology. Step 6 paper follow or return to opportunity.
Mobile uses stacked parameter groups and table alternative; no tiny multi-axis chart requirement.

## Flow D — Paper follow
Review opportunity version -> choose virtual allocation/quantity -> show fill-model assumptions -> confirm paper mode -> portfolio position -> updates/exit. Paper surfaces use persistent `Paper` label and cannot share a confirmation design that could be mistaken for live order submission.

## Flow E — Broker connect
Provider selection -> capability/permission explanation -> provider-hosted auth/OAuth where available -> callback/result -> masked account/capability state -> evidence sync progress.
Failure states: cancelled consent, token error, unsupported account, provider down, permissions incomplete, reconnect required.

## Flow F — Live execution
1. Entry from an eligible opportunity only.
2. Preflight checks: opportunity current, broker connected, capability available, market/instrument allowed, data freshness/known state.
3. Review ticket: opportunity version, broker/account, instrument, side, quantity, order type, current price context, fees/margin information when provider supports it, risk acknowledgement.
4. Explicit confirm action.
5. `Submitting` state prevents duplicate interaction.
6. Authoritative outcome: acknowledged/rejected OR `Unknown — reconciling`.
7. Status/fills detail with broker identifiers masked appropriately.

Mobile requirement: no one-tap swipe/gesture submission; confirmation remains deliberate and readable.

## Flow G — Expert publish
Eligibility status -> draft opportunity -> validation/disclosures -> preview exactly what users see -> explicit publish -> immutable version created. Material revision creates successor version; withdrawn/expired history remains auditable.

## Flow H — Compliance review
Queue -> identity/evidence/content details -> source documents/metadata -> decision with reason -> audit event -> affected public/publishing state. Destructive/takedown actions require confirmation; compliance notes do not leak to public UI.

## Responsive rules
- Data density decreases by grouping, not by deleting material risk/provenance information.
- Horizontal scroll is acceptable for true comparison tables; primary reading content should reflow.
- Touch target/focus behavior follows accessibility specification.
- Sidebars become drawers/pages with explicit open/close controls and focus management.