import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const headers={"x-content-type-options":"nosniff","x-frame-options":"DENY","permissions-policy":"camera=(), microphone=(), geolocation=()","cross-origin-opener-policy":"same-origin","cross-origin-resource-policy":"same-origin","strict-transport-security":"max-age=31536000","referrer-policy":"strict-origin-when-cross-origin"};
const routes=["/healthz","/","/trader","/options","/paper-trades","/security"];
const correlationPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function probePreviewSecurity(origin,transport=fetch){
  assert.match(origin,/^https:\/\/[a-z0-9]+-nivedge\.jagtapsumit192005\.workers\.dev$/,"Only immutable NIVEDGE preview hosts are permitted.");
  const correlations=new Set();
  for(const path of routes){
    const response=await transport(new URL(path,origin),{redirect:"error",cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(15000)});
    assert.equal(response.status,200,path+": status");
    const correlation=response.headers.get("x-nivedge-correlation-id")??"";
    assert.match(correlation,correlationPattern,path+": correlation id");
    assert.ok(!correlations.has(correlation),path+": correlation id must be unique per request");
    correlations.add(correlation);
    for(const [name,value] of Object.entries(headers))assert.equal(response.headers.get(name),path==="/paper-trades"&&name==="referrer-policy"?"no-referrer":value,path+": "+name);
    if(path==="/paper-trades"){
      assert.match(response.headers.get("cache-control")??"",/\bprivate\b/i);
      assert.match(response.headers.get("cache-control")??"",/\bno-store\b/i);
    }
    assert.match(response.headers.get("content-security-policy")??"",/frame-ancestors 'none'/,path+": containment CSP");
    assert.equal(response.headers.get("x-permitted-cross-domain-policies"),"none");
    assert.equal(response.headers.get("x-powered-by"),null,path+": framework header");
    if(path==="/healthz"){
      assert.equal(response.headers.get("cache-control"),"no-store");
      assert.deepEqual(await response.json(),{status:"ok",service:"nivedge-web"});
    }else{
      assert.match(response.headers.get("content-type")??"",/^text\/html(?:;|$)/i);
      await response.body?.cancel();
    }
  }
  return routes.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log("Preview security routes passed:",await probePreviewSecurity(process.argv[2]));
