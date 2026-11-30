import assert from "node:assert/strict";
import {secureWorkerResponse} from "../worker-response-security.mjs";
import {probePreviewSecurity} from "./probe-cloudflare-preview-security.mjs";

const req=path=>new Request("https://nivedge.jagtapsumit192005.workers.dev"+path);
const correlationPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const original=new Response("secret",{status:401,headers:{"cache-control":"public,max-age=60",vary:"Accept-Encoding","x-powered-by":"Next.js","set-cookie":"first=1; Path=/"}});
original.headers.append("set-cookie","second=2; Path=/");
const response=secureWorkerResponse(req("/api/development/paper"),original);
assert.equal(response.status,401);
assert.match(response.headers.get("x-nivedge-correlation-id")??"",correlationPattern);
assert.equal(response.headers.get("cache-control"),"private, no-store");
assert.equal(response.headers.get("vary"),"Accept-Encoding, Cookie");
assert.equal(response.headers.get("x-powered-by"),null);
assert.deepEqual(response.headers.getSetCookie(),original.headers.getSetCookie());
assert.equal(await response.text(),"secret");
assert.equal(original.headers.get("cache-control"),"public,max-age=60");
const auth=secureWorkerResponse(req("/account"),new Response(null,{status:302,headers:{location:"/sign-in"}}));
assert.match(auth.headers.get("x-nivedge-correlation-id")??"",correlationPattern);
assert.notEqual(auth.headers.get("x-nivedge-correlation-id"),response.headers.get("x-nivedge-correlation-id"));
assert.equal(auth.status,302);assert.equal(auth.headers.get("location"),"/sign-in");assert.equal(auth.headers.get("referrer-policy"),"no-referrer");
assert.equal(auth.headers.get("cache-control"),"private, no-store");
const publicResponse=secureWorkerResponse(req("/options"),new Response("public",{headers:{"cache-control":"public, max-age=60"}}));
assert.equal(publicResponse.headers.get("cache-control"),"public, max-age=60");
for (const path of ["/paper-trades","/paper-trades/fixture","/%70aper-trades/fixture"]) {
  const privatePaper=secureWorkerResponse(req(path),new Response("fixture",{headers:{"cache-control":"public, max-age=60","cdn-cache-control":"max-age=600","cloudflare-cdn-cache-control":"max-age=600","surrogate-control":"max-age=600"}}));
  assert.equal(privatePaper.headers.get("cache-control"),"private, no-store");
  assert.equal(privatePaper.headers.get("referrer-policy"),"no-referrer");
  for(const key of ["cdn-cache-control","cloudflare-cdn-cache-control","surrogate-control"])assert.equal(privatePaper.headers.get(key),"no-store");
}
const credentialed=secureWorkerResponse(new Request("https://nivedge.example/options",{headers:{authorization:"Bearer fixture"}}),new Response(null,{headers:{"cache-control":"public"}}));
assert.equal(credentialed.headers.get("cache-control"),"private, no-store");
assert.equal(secureWorkerResponse(req("/healthz"),new Response("ok")).headers.get("cache-control"),"no-store");
assert.equal(secureWorkerResponse(req("/api/development/profile"),new Response(null,{headers:{vary:"Cookie, Accept"}})).headers.get("vary"),"Cookie, Accept");
assert.match(response.headers.get("content-security-policy"),/frame-ancestors 'none'/);
assert.equal(response.headers.get("referrer-policy"),"no-referrer");
const cookiePage=secureWorkerResponse(req("/"),new Response("private",{headers:{"set-cookie":"fixture=1","cache-control":"public","content-security-policy":"script-src 'self'"}}));
assert.equal(cookiePage.headers.get("cache-control"),"private, no-store");
assert.equal(cookiePage.headers.get("vary"),"Cookie");
assert.match(cookiePage.headers.get("content-security-policy"),/script-src 'self'/);
assert.match(cookiePage.headers.get("content-security-policy"),/base-uri 'none'/);
assert.equal(secureWorkerResponse(req("/development"),new Response(null)).headers.get("vary"),"Cookie");
const preview="https://abc123-nivedge.jagtapsumit192005.workers.dev";
let calls=0;
const fixture=async(url,init)=>{
  calls++;assert.equal(url.origin,preview);assert.equal(init.credentials,"omit");assert.equal(init.redirect,"error");
  const value=url.pathname==="/healthz"?Response.json({status:"ok",service:"nivedge-web"}):new Response("<html></html>",{headers:{"content-type":"text/html"}});
  return secureWorkerResponse(new Request(url),value);
};
assert.equal(await probePreviewSecurity(preview,fixture),6);
await assert.rejects(probePreviewSecurity("https://example.com",fixture),/Only immutable/);
assert.equal(calls,6);
await assert.rejects(
  probePreviewSecurity(
    preview,
    async()=>Response.json(
      {status:"ok",service:"nivedge-web"},
      {headers:{"x-nivedge-correlation-id":"323e4567-e89b-42d3-a456-426614174000"}}
    )
  ),
  /x-content-type-options/
);
console.log("Worker response policy and immutable preview security probe tests passed.");
