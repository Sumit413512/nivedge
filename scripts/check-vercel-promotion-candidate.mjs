import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SHA_RE=/^[0-9a-f]{40}$/i;
const DOC_ONLY_ROOTS=["PROJECT_STATUS.md"];

export function isDocsOnlyPromotionPath(path){
  return DOC_ONLY_ROOTS.includes(path)||path.startsWith("docs/");
}

export function evaluateVercelPromotionCandidate({
  deploymentSha,
  mainSha,
  readyState,
  ssoScope,
  autoAssignCustomDomains,
  deploymentIsAncestor,
  changedPaths
}){
  const errors=[];
  if(!SHA_RE.test(deploymentSha??""))errors.push("Deployment Git SHA must be a full 40-character commit SHA.");
  if(!SHA_RE.test(mainSha??""))errors.push("Current main SHA must be a full 40-character commit SHA.");
  if(readyState!=="READY")errors.push("Vercel candidate must be in READY state.");
  if(ssoScope!=="all")errors.push("Vercel SSO/deployment protection must cover all targets before pre-launch promotion.");
  if(autoAssignCustomDomains!==false)errors.push("Automatic Vercel custom-domain assignment must remain disabled.");

  if(errors.length)return {ok:false,reason:"remote_control_failure",errors,runtimeChangedPaths:[]};

  if(deploymentSha===mainSha){
    return {ok:true,reason:"exact_sha",errors:[],runtimeChangedPaths:[]};
  }

  if(deploymentIsAncestor!==true){
    return {
      ok:false,
      reason:"not_ancestor",
      errors:["The deployment SHA is not an ancestor of current main; refusing an unrelated or forward/rewrite promotion."],
      runtimeChangedPaths:[]
    };
  }

  const runtimeChangedPaths=(changedPaths??[]).filter(path=>!isDocsOnlyPromotionPath(path));
  if(runtimeChangedPaths.length){
    return {
      ok:false,
      reason:"runtime_drift",
      errors:["Current main contains runtime/config/workflow changes newer than the deployment candidate."],
      runtimeChangedPaths
    };
  }

  return {ok:true,reason:"docs_only_drift",errors:[],runtimeChangedPaths:[]};
}

function parseArgs(argv){
  const values={};
  for(let i=0;i<argv.length;i+=1){
    const token=argv[i];
    if(!token.startsWith("--"))throw new Error(`Unexpected argument: ${token}`);
    const value=argv[i+1];
    if(value===undefined||value.startsWith("--"))throw new Error(`Missing value for ${token}`);
    values[token.slice(2)]=value;
    i+=1;
  }
  return values;
}

function git(args){
  return execFileSync("git",args,{encoding:"utf8"}).trim();
}

function gitCommitExists(sha){
  const result=spawnSync("git",["cat-file","-e",`${sha}^{commit}`],{encoding:"utf8"});
  return result.status===0;
}

function isAncestor(older,newer){
  const result=spawnSync("git",["merge-base","--is-ancestor",older,newer],{encoding:"utf8"});
  if(result.status===0)return true;
  if(result.status===1)return false;
  throw new Error((result.stderr||result.stdout||"git merge-base failed").trim());
}

function changedPathsBetween(older,newer){
  const output=git(["diff","--name-only",`${older}..${newer}`]);
  return output?output.split(/\r?\n/).filter(Boolean):[];
}

function parseFalse(value,name){
  if(value==="false")return false;
  if(value==="true")return true;
  throw new Error(`${name} must be exactly true or false.`);
}

export function runPromotionPreflight(argv=process.argv.slice(2)){
  const args=parseArgs(argv);
  const deploymentSha=args["deployment-sha"];
  const mainSha=args["main-sha"]??git(["rev-parse","HEAD"]);
  const readyState=args["ready-state"];
  const ssoScope=args["sso-scope"];
  const autoAssignCustomDomains=parseFalse(args["auto-assign-custom-domains"],"--auto-assign-custom-domains");

  for(const [label,sha] of [["deployment",deploymentSha],["main",mainSha]]){
    if(!SHA_RE.test(sha??""))throw new Error(`${label} SHA must be a full 40-character commit SHA.`);
    if(!gitCommitExists(sha))throw new Error(`${label} SHA is not available in the local Git history: ${sha}`);
  }

  const deploymentIsAncestor=deploymentSha===mainSha?true:isAncestor(deploymentSha,mainSha);
  const changedPaths=deploymentIsAncestor&&deploymentSha!==mainSha
    ?changedPathsBetween(deploymentSha,mainSha)
    :[];

  const result=evaluateVercelPromotionCandidate({
    deploymentSha,
    mainSha,
    readyState,
    ssoScope,
    autoAssignCustomDomains,
    deploymentIsAncestor,
    changedPaths
  });

  if(!result.ok){
    console.error("Vercel protected-candidate promotion preflight FAILED.");
    for(const error of result.errors)console.error("- "+error);
    if(result.runtimeChangedPaths.length){
      console.error("Runtime-affecting drift:");
      for(const path of result.runtimeChangedPaths.slice(0,50))console.error("- "+path);
    }
    process.exitCode=1;
    return result;
  }

  console.log(
    result.reason==="exact_sha"
      ?"Vercel promotion preflight passed: candidate Git SHA exactly matches current main."
      :"Vercel promotion preflight passed: candidate is behind current main only by reviewed documentation/status files."
  );
  return result;
}

if(process.argv[1]?.endsWith("check-vercel-promotion-candidate.mjs")){
  try{runPromotionPreflight();}
  catch(error){
    console.error(error instanceof Error?error.message:String(error));
    process.exitCode=1;
  }
}
