import { evaluateThesis, thesisInstant, type ThesisAssumption, type ThesisObservation, type ThesisReviewInput } from "./thesis-review";
import { createThesisReplay } from "./thesis-replay";

export interface ResearchScope {
  readonly tenantId: string;
  readonly publicationId: string;
  readonly contentSha256: string;
  readonly publishedAt: string;
}
export interface AssumptionRevision {
  readonly revision: number;
  readonly recordedAt: string;
  readonly assumptions: readonly ThesisAssumption[];
}
export interface ResearchObservation extends ThesisObservation {
  readonly recordedAt: string;
  readonly artifactSha256: string;
}
export interface ResearchHistory {
  readonly scope: ResearchScope;
  readonly revisions: readonly AssumptionRevision[];
  readonly observations: readonly ResearchObservation[];
}
const MAX_REVISIONS = 64;
const MAX_HISTORY_OBSERVATIONS = 256;
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
const digestPattern = /^[0-9a-f]{64}$/;

export function validateResearchScope(scope: ResearchScope) {
  if (typeof scope.tenantId !== "string" || !idPattern.test(scope.tenantId) ||
      typeof scope.publicationId !== "string" || !idPattern.test(scope.publicationId) ||
      typeof scope.contentSha256 !== "string" || !digestPattern.test(scope.contentSha256)) {
    throw new TypeError("Invalid research scope.");
  }
  thesisInstant(scope.publishedAt);
}
function sameScope(a: ResearchScope,b: ResearchScope) {
  return a.tenantId === b.tenantId && a.publicationId === b.publicationId &&
    a.contentSha256 === b.contentSha256 && thesisInstant(a.publishedAt) === thesisInstant(b.publishedAt);
}
function baseInput(scope: ResearchScope,asOf: string, assumptions: readonly ThesisAssumption[], observations: readonly ThesisObservation[]): ThesisReviewInput {
  return {publicationId:scope.publicationId,contentSha256:scope.contentSha256,publishedAt:scope.publishedAt,
    asOf,assumptions,observations};
}

/** Internal history projection. Trusted callers must resolve authorization
 * and supply server-recorded timestamps. This module is not a storage adapter
 * or an authorization service; it does not establish source authenticity. */
export function emptyResearchHistory(scope: ResearchScope): ResearchHistory {
  validateResearchScope(scope);
  return {scope:{tenantId:scope.tenantId,publicationId:scope.publicationId,contentSha256:scope.contentSha256,publishedAt:scope.publishedAt},
    revisions:[],observations:[]};
}
function validateHistory(history: ResearchHistory, scope: ResearchScope) {
  validateResearchScope(scope);
  validateResearchScope(history.scope);
  if (!sameScope(history.scope,scope)) throw new Error("Research scope mismatch.");
  if (!Array.isArray(history.revisions) || history.revisions.length > MAX_REVISIONS ||
      !Array.isArray(history.observations) || history.observations.length > MAX_HISTORY_OBSERVATIONS) throw new RangeError("History capacity exceeded.");
  // Array.isArray narrows readonly arrays to any[]; restore the declared types.
  const revisions: readonly AssumptionRevision[] = history.revisions;
  const observations: readonly ResearchObservation[] = history.observations;
  let previous = thesisInstant(scope.publishedAt);
  const knownIds = new Set<string>();
  let activeIds = new Set<string>();
  for (let i=0;i<revisions.length;i++) {
    const revision=revisions[i];
    const stamp=thesisInstant(revision.recordedAt);
    if (revision.revision !== i+1 || stamp <= previous) throw new TypeError("Invalid revision sequence.");
    evaluateThesis(baseInput(scope,revision.recordedAt,revision.assumptions,[]));
    const nextIds = new Set<string>();
    for (const a of revision.assumptions) {
      if (knownIds.has(a.id) && !activeIds.has(a.id)) throw new Error("Retired assumption ID.");
      knownIds.add(a.id);
      nextIds.add(a.id);
    }
    activeIds = nextIds;
    previous=stamp;
  }
  const seen=new Set<string>();
  let previousObservation=thesisInstant(scope.publishedAt);
  let revisionIndex = 0;
  let activeRevision: AssumptionRevision | undefined;
  let nextRevisionTime = revisions.length ? thesisInstant(revisions[0].recordedAt) : undefined;
  for(const observation of observations) {
    const recorded=thesisInstant(observation.recordedAt);
    if (recorded < previousObservation || recorded < thesisInstant(observation.availableAt) ||
        !knownIds.has(observation.assumptionId) || seen.has(observation.id) || observation.sourceRights !== "permitted" ||
        typeof observation.artifactSha256 !== "string" || !digestPattern.test(observation.artifactSha256)) throw new TypeError("Invalid observation history.");
    // Ensure the assumption existed in the revision visible at ingestion time.
    while (nextRevisionTime !== undefined && nextRevisionTime <= recorded) {
      activeRevision = revisions[revisionIndex++];
      nextRevisionTime = revisionIndex < revisions.length
        ? thesisInstant(revisions[revisionIndex].recordedAt)
        : undefined;
    }
    if (!activeRevision?.assumptions.some(a=>a.id===observation.assumptionId)) throw new TypeError("Observation has no active assumption.");
    evaluateThesis(baseInput(scope,observation.recordedAt,activeRevision.assumptions,[observation]));
    seen.add(observation.id);
    previousObservation=recorded;
  }
}
function latestTime(history: ResearchHistory): bigint {
  const stamps=[history.scope.publishedAt,history.revisions.at(-1)?.recordedAt,history.observations.at(-1)?.recordedAt].filter((x):x is string=>x!==undefined);
  return stamps.map(thesisInstant).reduce((a,b)=>a>b?a:b);
}

export function appendAssumptionRevision(history: ResearchHistory,scope: ResearchScope,expectedRevision:number,recordedAt:string,assumptions:readonly ThesisAssumption[]):ResearchHistory {
  validateHistory(history,scope);
  if (expectedRevision!==history.revisions.length) throw new Error("Revision conflict.");
  if (history.revisions.length>=MAX_REVISIONS || thesisInstant(recordedAt)<=latestTime(history)) throw new RangeError("Revision time or capacity invalid.");
  evaluateThesis(baseInput(scope,recordedAt,assumptions,[]));
  // A retained identifier represents the same assumption across revisions.
  // Retired IDs must not be reintroduced; changed meaning requires a new ID.
  const activeIds=new Set(history.revisions.at(-1)?.assumptions.map(a=>a.id)??[]);
  const priorIds=new Set(history.revisions.flatMap(r=>r.assumptions.map(a=>a.id)));
  for(const a of assumptions) if(priorIds.has(a.id)&&!activeIds.has(a.id)) throw new Error("Retired assumption ID.");
  return {...history,revisions:[...history.revisions,{revision:expectedRevision+1,recordedAt,
    assumptions:assumptions.map(a=>({id:a.id,maxEvidenceAgeMs:a.maxEvidenceAgeMs}))}]};
}

export function appendResearchObservation(history:ResearchHistory,scope:ResearchScope,expectedRevision:number,observation:ResearchObservation):ResearchHistory {
  validateHistory(history,scope);
  if(expectedRevision!==history.revisions.length)throw new Error("Revision conflict.");
  if(history.observations.length>=MAX_HISTORY_OBSERVATIONS||thesisInstant(observation.recordedAt)<latestTime(history))throw new RangeError("Observation time or capacity invalid.");
  if(observation.sourceRights!=="permitted")throw new Error("Source rights unconfirmed.");
  const candidate={...history,observations:[...history.observations,{
    id:observation.id,assumptionId:observation.assumptionId,sourceId:observation.sourceId,
    observedAt:observation.observedAt,availableAt:observation.availableAt,stance:observation.stance,
    sourceRights:observation.sourceRights,recordedAt:observation.recordedAt,artifactSha256:observation.artifactSha256
  }]};
  validateHistory(candidate,scope);
  return candidate;
}

/** Current rights are resolved separately from historical availability. Missing
 * source rights deny inclusion even if permission was recorded in the past. */
export async function replayResearchHistory(history:ResearchHistory,scope:ResearchScope,asOf:string,permittedSources:ReadonlySet<string>) {
  validateHistory(history,scope);
  const cutoff=thesisInstant(asOf);
  const revision=history.revisions.filter(r=>thesisInstant(r.recordedAt)<=cutoff).at(-1);
  const assumptions=revision?.assumptions??[];
  const active=new Set(assumptions.map(a=>a.id));
  const observations=history.observations.filter(o=>thesisInstant(o.recordedAt)<=cutoff &&
    o.sourceRights==="permitted" && permittedSources.has(o.sourceId) && active.has(o.assumptionId));
  // Capture the selected artifact references before the async digest operation.
  const artifacts=observations.map(o=>({observationId:o.id,artifactSha256:o.artifactSha256,recordedAt:o.recordedAt}))
    .sort((a,b)=>a.observationId<b.observationId?-1:a.observationId>b.observationId?1:0);
  const replay=await createThesisReplay(baseInput(scope,asOf,assumptions,observations));
  return {revision:revision?.revision??0,replay,artifacts};
}
