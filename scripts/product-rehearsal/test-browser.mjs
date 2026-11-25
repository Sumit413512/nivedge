import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import {createFixtures,withdrawFixture,revokePaper,seedPaperQuote} from "./fixtures.mjs";

const base="http://127.0.0.1:3100";
const tools=process.env.NIVEDGE_REHEARSAL_BROWSER_TOOLS;
assert.ok(tools&&isAbsolute(tools));
const {chromium}=createRequire(tools+"/package.json")("playwright");
const fixtures=await createFixtures();
for(let i=0;i<90;i++){
  const r=await fetch(base+"/healthz",{signal:AbortSignal.timeout(2000)}).catch(()=>null);
  if(r?.ok)break;
  assert.ok(i<89,"Product rehearsal app did not start");
  await delay(500);
}
async function signIn(page,role){
  await page.goto(base+"/development");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email",{exact:true}).fill(fixtures.users[role].email);
  await page.getByLabel("Password",{exact:true}).fill(fixtures.users[role].password);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  if(role==="outsider"){
    await page.getByRole("alert").filter({hasText:"Unable to sign in"}).waitFor();
    return;
  }
  try {
    await page.getByRole("link",{name:"Open development opportunities",exact:true}).waitFor();
    assert.ok((await page.context().cookies()).some(cookie=>cookie.name.startsWith("sb-")),"Expected a real local session cookie");
  }catch(error){
    console.log("Browser Auth diagnostic:",JSON.stringify({pathname:new URL(page.url()).pathname,queryError:new URL(page.url()).searchParams.get("error"),signInForm:await page.getByRole("button",{name:"Sign in",exact:true}).count(),sessionCookieCount:(await page.context().cookies()).filter(c=>c.name.startsWith("sb-")).length}));
    throw error;
  }
}
async function fit(page){
  assert.ok(await page.locator("main").evaluate(el=>el.scrollWidth<=el.clientWidth+2),"Main content must not overflow viewport");
}
async function getJson(page,path){
  const r=await page.request.get(base+path);
  return {status:r.status(),body:await r.json()};
}
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true});
  page.setDefaultTimeout(30000);
  assert.equal((await getJson(page,"/api/development/paper/portfolio")).status,401);
  await signIn(page,"reader");
  await page.getByRole("link",{name:"Open development opportunities"}).click();
  await page.getByLabel("Compare Fixture reviewed long").check();
  await page.getByLabel("Compare Fixture reviewed short").check();
  assert.equal(await page.getByText("Fixture hidden draft",{exact:true}).count(),0);
  await page.getByRole("button",{name:"Compare selected opportunities"}).click();
  await page.getByRole("table").waitFor();
  assert.equal(await page.getByRole("columnheader").count(),3);
  assert.equal(await page.getByRole("row",{name:/Broker performance/}).getByText("Not available",{exact:true}).count(),2);
  await page.getByRole("link",{name:"Fixture reviewed long",exact:true}).click();
  await page.getByRole("heading",{name:"Evidence Passport"}).waitFor();
  assert.match(await page.locator("article code").first().innerText(),/^[a-f0-9]{64}$/);
  const lab=page.getByRole("region",{name:"Stress Lab — what-if tests"});
  await lab.getByLabel("Assumed entry price").fill("100");
  await lab.getByLabel("Assumed exit price").fill("110");
  await lab.getByLabel("Quantity (whole shares)").fill("10");
  await lab.getByLabel("Assumed total costs").fill("5");
  await lab.getByLabel("Adverse price change").fill("100");
  await lab.getByRole("button",{name:"Calculate scenarios"}).click();
  await lab.getByText("Five hypothetical scenarios calculated.").waitFor();
  assert.equal(await lab.locator("tbody tr").count(),5);
  const shock=lab.getByRole("row").filter({hasText:"Adverse entry"});
  assert.match(await shock.innerText(),/85\.00/);
  await lab.getByLabel("Assumed entry price").fill("101");
  await lab.getByText("No what-if tests are available for this trade idea.").waitFor();
  const save=page.getByRole("region",{name:"Save a paper plan"});
  await save.getByLabel("Quantity").fill("2");
  await save.getByRole("button",{name:"Save paper plan"}).click();
  await page.waitForURL(url=>url.pathname==="/development/paper"&&url.searchParams.has("requestId"));
  const requestId=new URL(page.url()).searchParams.get("requestId");
  const plan=await getJson(page,"/api/development/paper?requestId="+requestId);
  assert.equal(plan.status,200);assert.equal(plan.body.status,"ok");
  await page.getByLabel("Your note",{exact:true}).fill("Disposable plan risk reviewed");
  await page.getByRole("button",{name:"Save journal note",exact:true}).click();
  await page.getByText("Journal note saved.",{exact:true}).waitFor();
  await page.reload();
  await page.getByText("Disposable plan risk reviewed",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Prepare paper plan",exact:true}).click();
  await page.getByRole("heading",{name:"Open a simulated position"}).waitFor();
  await page.getByLabel("Stop loss",{exact:true}).fill("90");
  await page.getByLabel("Target (optional)",{exact:true}).fill("120");
  await page.getByRole("button",{name:"Open simulated position",exact:true}).click();
  await page.getByText("An approved fresh quote is unavailable for this plan. No fill was created.",{exact:true}).waitFor();
  seedPaperQuote(fixtures,requestId,"entry");
  await page.getByRole("button",{name:"Open simulated position",exact:true}).click();
  await page.getByText("Simulated position opened.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Close simulated position",exact:true}).click();
  await page.getByRole("button",{name:"Confirm simulated close",exact:true}).click();
  await page.getByText("An approved fresh quote is unavailable for this plan. No fill was created.",{exact:true}).waitFor();
  seedPaperQuote(fixtures,requestId,"exit");
  await page.getByRole("button",{name:"Confirm simulated close",exact:true}).click();
  await page.getByText("Simulated position closed. P&L includes recorded simulated charges.",{exact:true}).waitFor();
  await page.reload();
  await page.getByText("Disposable plan risk reviewed",{exact:true}).waitFor();
  const closed=await getJson(page,"/api/development/paper?requestId="+requestId);
  assert.equal(closed.status,200);assert.equal(closed.body.trading.request.status,"completed");
  assert.equal(closed.body.trading.position.entryPrice,100);assert.equal(closed.body.trading.position.exitPrice,110);
  assert.equal(closed.body.trading.position.quantity,2);
  await page.getByRole("link",{name:"View paper portfolio"}).click();
  await page.getByRole("heading",{name:"Closed paper result audit"}).waitFor();
  await page.getByRole("button",{name:"Download calculation audit (JSON)"}).waitFor();
  const outcomes=page.getByRole("region",{name:"Closed paper outcomes"});
  await outcomes.waitFor();
  assert.equal(await outcomes.getByRole("table").locator("tbody tr").count(),1);
  assert.match(await outcomes.getByRole("table").locator("tbody tr").first().innerText(),/18\.00/);
  assert.equal(await outcomes.getByText("Positive net outcomes",{exact:true}).locator("..").locator("dd").innerText(),"1");
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download calculation audit (JSON)"}).click()]);
  const audit=JSON.parse(await readFile(await download.path(),"utf8"));
  assert.equal(audit.executionMode,"paper");assert.equal(audit.recordCount,1);assert.equal(audit.gross,20);assert.equal(audit.charges,2);assert.equal(audit.net,18);
  assert.equal(audit.inputs[0].requestId,requestId);assert.equal(audit.inputs[0].entry,100);assert.equal(audit.inputs[0].exit,110);assert.match(audit.inputHash,/^[a-f0-9]{64}$/);
  const mobile=await browser.newPage({viewport:{width:375,height:760},isMobile:true,hasTouch:true});
  mobile.setDefaultTimeout(30000);
  await signIn(mobile,"peer");
  assert.equal((await getJson(mobile,"/api/development/paper?requestId="+requestId)).status,404);
  const peer=await getJson(mobile,"/api/development/paper/portfolio");
  assert.equal(peer.status,200);assert.equal(peer.body.items.length,0);
  await mobile.goto(base+"/development/experts");
  await mobile.getByLabel("Fixture Alpha",{exact:true}).check();
  await mobile.getByLabel("Fixture Beta",{exact:true}).check();
  await mobile.getByRole("button",{name:"Compare selected authors"}).click();
  await mobile.getByRole("table").waitFor();
  assert.equal(await mobile.getByRole("columnheader").count(),3);
  await fit(mobile);
  await mobile.goto(base+"/development/opportunities/"+fixtures.publicationIds[1]);
  await mobile.getByRole("heading",{name:"Stress Lab — what-if tests"}).waitFor();
  await fit(mobile);
  withdrawFixture(fixtures);
  await page.goto(base+"/development/opportunities/compare?id="+fixtures.publicationIds[0]+"&id="+fixtures.publicationIds[1]);
  await page.getByRole("alert").filter({hasText:"This comparison is unavailable"}).waitFor();
  assert.equal(await page.getByRole("table").count(),0);
  assert.equal((await getJson(page,"/api/development/paper?requestId="+requestId)).status,200);
  await page.goto(base+"/development/paper/portfolio");
  await page.getByRole("button",{name:"Download calculation audit (JSON)"}).waitFor();
  revokePaper(fixtures);
  await page.getByRole("button",{name:"Refresh portfolio"}).click();
  await page.getByText("Portfolio access has expired.",{exact:false}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Download calculation audit (JSON)"}).count(),0);
  assert.equal(await page.getByRole("region",{name:"Closed paper outcomes"}).count(),0);
  assert.equal((await getJson(page,"/api/development/paper?requestId="+requestId)).status,403);
  const outsider=await browser.newPage();
  await signIn(outsider,"outsider");
  await outsider.goto(base+"/development/experts");
  await outsider.waitForURL(base+"/development");
  console.log("Isolated authenticated desktop/mobile product journeys passed: comparison, fingerprint, stress, journal persistence, quote-gated open/close, nonzero audit export, peer isolation, withdrawal, revocation and unapproved-user denial.");
}finally{await browser.close();}
