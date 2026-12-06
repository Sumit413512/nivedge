import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  evaluateVercelPromotionCandidate,
  isDocsOnlyPromotionPath
} from "./check-vercel-promotion-candidate.mjs";

const a="a".repeat(40),b="b".repeat(40);
const base={
  deploymentSha:a,
  mainSha:a,
  readyState:"READY",
  ssoScope:"all",
  autoAssignCustomDomains:false,
  deploymentIsAncestor:true,
  changedPaths:[]
};

assert.equal(evaluateVercelPromotionCandidate(base).reason,"exact_sha");

const docs=evaluateVercelPromotionCandidate({
  ...base,
  mainSha:b,
  changedPaths:[
    "PROJECT_STATUS.md",
    "docs/00-project/NIVEDGE_DEVELOPMENT_TRACKER.md",
    "docs/00-project/CURRENT_WORKING_CHECKPOINT.md"
  ]
});
assert.equal(docs.ok,true);
assert.equal(docs.reason,"docs_only_drift");

for(const path of [
  "src/components/site-header.tsx",
  "vercel.json",
  "config/vercel-prelaunch-control.json",
  ".github/workflows/ci.yml",
  "package.json"
]){
  const result=evaluateVercelPromotionCandidate({...base,mainSha:b,changedPaths:[path]});
  assert.equal(result.ok,false,`Runtime/config drift must block: ${path}`);
  assert.equal(result.reason,"runtime_drift");
  assert.deepEqual(result.runtimeChangedPaths,[path]);
}

assert.equal(
  evaluateVercelPromotionCandidate({...base,mainSha:b,deploymentIsAncestor:false}).reason,
  "not_ancestor"
);
assert.equal(
  evaluateVercelPromotionCandidate({...base,readyState:"BUILDING"}).reason,
  "remote_control_failure"
);
assert.equal(
  evaluateVercelPromotionCandidate({...base,ssoScope:"production"}).reason,
  "remote_control_failure"
);
assert.equal(
  evaluateVercelPromotionCandidate({...base,autoAssignCustomDomains:true}).reason,
  "remote_control_failure"
);

assert.equal(isDocsOnlyPromotionPath("PROJECT_STATUS.md"),true);
assert.equal(isDocsOnlyPromotionPath("docs/07-operations/release.md"),true);
assert.equal(isDocsOnlyPromotionPath("README.md"),false);
assert.equal(isDocsOnlyPromotionPath("src/app/page.tsx"),false);

const source=readFileSync("scripts/check-vercel-promotion-candidate.mjs","utf8");
for(const required of [
  '["merge-base","--is-ancestor"',
  '["diff","--name-only"',
  'readyState!=="READY"',
  'ssoScope!=="all"',
  'autoAssignCustomDomains!==false',
  'path.startsWith("docs/")',
  '"PROJECT_STATUS.md"'
]){
  assert.ok(source.includes(required),`Promotion guard source missing: ${required}`);
}

console.log("Vercel promotion guard tests passed: exact SHA, docs-only drift, runtime drift and remote pre-launch controls verified.");
