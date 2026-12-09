import assert from "node:assert/strict";
import {createHmac,createHash} from "node:crypto";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import {createFixtures,withdrawFixture,revokePaper,seedPaperQuote,publishConsentFixture,verifyConsentReceipts} from "./fixtures.mjs";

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
// Only disposable authenticator material from the isolated local Auth UI.
function fixtureTotp(secret){
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const normalized=secret.trim().replace(/=+$/,"").toUpperCase();
  if(!/^[A-Z2-7]{16,128}$/.test(normalized))throw Error("Invalid local TOTP material.");
  let bits=0,value=0;const bytes=[];
  for(const char of normalized){value=(value<<5)|alphabet.indexOf(char);bits+=5;if(bits>=8){bytes.push((value>>(bits-8))&255);bits-=8;}}
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const mac=createHmac("sha1",Buffer.from(bytes)).update(counter).digest();
  const code=(mac.readUInt32BE(mac[mac.length-1]&15)&0x7fffffff)%1000000;
  return String(code).padStart(6,"0");
}
// Reach controls through the actual keyboard tab sequence, not locator.focus().
async function tabTo(page,locator,limit=90){
  for(let i=0;i<=limit;i++){
    if(await locator.evaluate(el=>document.activeElement===el))return;
    await page.keyboard.press("Tab");
  }
  throw Error("Keyboard focus could not reach expected control.");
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
  const screenshots = process.env.NIVEDGE_TERMINAL_SCREENSHOTS;
  if (screenshots && process.env.GITHUB_EVENT_NAME === "pull_request") {
    const before = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      for (const [name, route] of [["home", "/"], ["options", "/options"], ["trader", "/trader"]]) {
        await before.goto("https://nivedge.jagtapsumit192005.workers.dev" + route, { waitUntil: "domcontentloaded", timeout: 12000 });
        await before.locator("main").waitFor({ timeout: 6000 });
        await before.screenshot({ path: `${screenshots}/before-${name}.png`, timeout: 6000 });
      }
    } catch { console.log("Stable baseline was unreachable for screenshots."); }
    finally { await before.close(); }
  }
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  if (screenshots) await page.screenshot({path: `${screenshots}/after-home.png`});
  await page.getByRole("heading", { level: 1, name: "Discover the market. Plan the trade." }).waitFor();
  const brand = page.getByRole("link", { name: "NIVEDGE home" });
  await brand.locator("img").waitFor();
  assert.ok(await brand.locator("img").evaluate(async mark => { await mark.decode(); return mark.naturalWidth > 0; }),
    "Header wordmark must load as an image");
  assert.match(await brand.locator("img").getAttribute("src"), /nivedge-logo\.jpg/);
  assert.match(await page.locator('link[rel="icon"]').getAttribute("href"), /nivedge-mark\.jpg/);
  const commandTrigger = page.getByRole("button", { name: "Find /" });
  await page.keyboard.press("/");
  const commandDialog = page.getByRole("dialog", { name: "Find a Nivedge destination" });
  await commandDialog.waitFor();
  const commandInput = commandDialog.getByRole("textbox", { name: "Find a Nivedge destination" });
  assert.ok(await commandInput.evaluate(el => document.activeElement === el));

  await commandInput.fill("bank nifty");
  const bankNiftyResult = commandDialog.locator('a[data-market-symbol="BANKNIFTY"]');
  await bankNiftyResult.waitFor();
  assert.equal(await bankNiftyResult.getAttribute("href"), "/markets?symbol=BANKNIFTY");

  await commandInput.fill("usd/inr");
  const usdInrResult = commandDialog.locator('a[data-market-symbol="USDINR"]');
  await usdInrResult.waitFor();
  assert.equal(await usdInrResult.getAttribute("href"), "/markets/fx?pair=USDINR");

  await commandInput.fill("infy");
  await commandDialog.getByText("No matching Nivedge destination or reviewed instrument.", { exact: true }).waitFor();

  await commandInput.fill("");
  await page.keyboard.press("Escape");
  assert.ok(await commandTrigger.evaluate(el => document.activeElement === el));

  await page.keyboard.press("/");
  await commandInput.fill("btc");
  const btcResult = commandDialog.locator('a[data-market-symbol="BTCUSD"]');
  await btcResult.waitFor();
  assert.equal(await btcResult.getAttribute("href"), "/markets/crypto?symbol=BTCUSD");
  await btcResult.click();
  await page.waitForURL(base + "/markets/crypto?symbol=BTCUSD");
  await page.getByRole("heading", { level: 1, name: "Crypto market desk" }).waitFor();

  await page.goto(base);
  await page.getByRole("heading", { level: 1, name: "Discover the market. Plan the trade." }).waitFor();
  const scenario = page.getByRole("region", { name: "Plan risk preview" });
  await scenario.getByText("₹120", { exact: true }).waitFor();
  const sell = scenario.getByRole("button", { name: "Sell" });
  await tabTo(page, sell, 34);
  await page.keyboard.press("Enter");
  assert.equal(await sell.getAttribute("aria-pressed"), "true");
  await scenario.getByText("₹195", { exact: true }).waitFor();
  await scenario.getByText("Planned risk ₹45. Target reward ₹30 per unit.", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Open Markets" }).first().click();
  await page.waitForURL(base + "/markets");
  const search = page.getByRole("searchbox", { name: "Search by name or symbol" });
  await search.fill("bank nifty");
  await search.press("ArrowDown");
  await page.keyboard.press("Escape");
  assert.ok(await search.evaluate(el => document.activeElement === el));
  await search.fill("bank nifty");
  await search.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForURL(base + "/markets?symbol=BANKNIFTY");
  assert.equal(await page.getByRole("link", { name: /Plan a Paper Trade/ }).getAttribute("href"), "/trader?symbol=BANKNIFTY#paper-trade");
  assert.equal(await page.getByRole("link", { name: /Review Research/ }).getAttribute("href"), "/research?symbol=BANKNIFTY");
  assert.equal(await page.getByRole("navigation", { name: "BANKNIFTY workflow" }).getByRole("link", { name: /Markets/ }).getAttribute("aria-current"), "page");
  await page.getByRole("button", { name: "Add to watchlist" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Remove from watchlist" }).waitFor();
  if (screenshots) await page.screenshot({path: `${screenshots}/after-markets.png`});

  await page.context().grantPermissions(["notifications"], { origin: base });
  await page.goto(base + "/watchlist");
  await page.getByRole("heading", { level: 1, name: "Watch the markets you care about. Define the level that matters." }).waitFor();
  const notificationPanel = page.getByRole("region", { name: "Browser alert delivery" });
  await notificationPanel.waitFor();
  const notificationPermission = await page.evaluate(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );
  if (notificationPermission === "default") {
    const enableNotifications = notificationPanel.getByRole("button", { name: "Enable browser notifications" });
    await enableNotifications.waitFor();
    await enableNotifications.click();
    await notificationPanel.getByText("Enabled on this device.", { exact: false }).waitFor();
  } else if (notificationPermission === "granted") {
    await notificationPanel.getByText("Enabled on this device.", { exact: false }).waitFor();
  } else if (notificationPermission === "unsupported") {
    await notificationPanel.getByText("This browser does not expose notification delivery.", { exact: false }).waitFor();
  } else {
    await notificationPanel.getByText("Blocked by this browser.", { exact: false }).waitFor();
  }
  const savedMarkets = page.getByRole("region", { name: "Saved markets" });
  await savedMarkets.getByText("BANKNIFTY", { exact: true }).waitFor();
  await page.getByRole("combobox", { name: "Instrument" }).selectOption("BANKNIFTY");
  const alertTarget = page.getByRole("spinbutton", { name: "Target price / index level" });
  await alertTarget.fill("1000000000001");
  await page.getByRole("button", { name: "Save alert" }).click();
  await page.getByRole("status").filter({ hasText: "Enter a target above zero and no greater than 1 trillion." }).waitFor();
  await alertTarget.fill("50000");
  await page.getByRole("button", { name: "Save alert" }).click();
  await page.getByRole("status").filter({ hasText: "Alert saved in this browser." }).waitFor();
  const bankAlert = page.getByRole("table", { name: "Saved price alerts" }).getByRole("row").filter({ hasText: "BANKNIFTY" });
  await bankAlert.getByText("Price unavailable", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("table", { name: "Saved price alerts" }).getByRole("row").filter({ hasText: "BANKNIFTY" }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-watchlist-alert.png`});

  await page.evaluate(() => sessionStorage.setItem("nivedge.market-watchlist.v1", '["BANKNIFTY"]'));
  await page.goto(base + "/markets?symbol=BANKNIFTY");
  await page.getByRole("button", { name: "Remove from watchlist" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Add to watchlist" }).waitFor();
  await page.goto(base + "/watchlist");
  await page.getByRole("table", { name: "Saved price alerts" }).getByText("BANKNIFTY", { exact: true }).waitFor();
  await page.getByText("Your watchlist is empty.", { exact: true }).waitFor();
  await page.goto(base + "/markets?symbol=BANKNIFTY");
  await page.getByRole("link", { name: "Open Option Chain" }).click();
  await page.waitForURL(base + "/options?symbol=BANKNIFTY");
  await page.getByRole("heading", { name: "Indian Option Chain" }).waitFor();
  assert.equal(await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Options" }).getAttribute("aria-current"), "page");
  await page.getByText("Option Chain prices are unavailable.", { exact: true }).waitFor();
  if (screenshots) await page.screenshot({path: `${screenshots}/after-options.png`});
  await page.getByRole("link", { name: "Open Paper Trade" }).click();
  await page.waitForURL(base + "/trader?symbol=BANKNIFTY#paper-trade");
  await page.getByText("Saved Ideas", { exact: true }).first().waitFor();
  assert.equal(await page.getByText("Watchlist", { exact: true }).count(), 0, "Trader must not reuse the market Watchlist label for session-local research ideas.");

  const traderActionBar = page.getByRole("region", { name: "Trader action bar" });
  const traderSearch = traderActionBar.getByRole("searchbox", {
    name: "Search symbol or source",
  });
  await page.locator('[aria-label="Trader keyboard shortcuts"]').waitFor();
  assert.equal(
    await traderSearch.getAttribute("aria-keyshortcuts"),
    "Alt+Shift+F",
    "Trader search must expose its reviewed desktop keyboard shortcut.",
  );
  assert.equal(
    await traderActionBar.getByRole("button", { name: "Paper Trade" }).getAttribute("aria-keyshortcuts"),
    "Alt+Shift+P",
    "Paper Trade navigation control must expose its reviewed shortcut.",
  );

  await page.keyboard.press("Alt+Shift+F");
  assert.ok(
    await traderSearch.evaluate((element) => document.activeElement === element),
    "Alt+Shift+F must focus Trader search.",
  );
  await page.keyboard.press("Alt+Shift+P");
  assert.ok(
    await traderSearch.evaluate((element) => document.activeElement === element),
    "Trader shortcut must stay suppressed while search is editable",
  );

  await page.locator("#setups").focus();
  for (const [shortcut, targetId] of [
    ["Alt+Shift+I", "setups"],
    ["Alt+Shift+D", "setup-details"],
    ["Alt+Shift+P", "paper-trade"],
    ["Alt+Shift+O", "paper-positions"],
    ["Alt+Shift+J", "journal"],
  ]) {
    await page.keyboard.press(shortcut);
    assert.equal(
      await page.evaluate(() => document.activeElement?.id ?? ""),
      targetId,
      `${shortcut} must focus #${targetId} without creating trading state.`,
    );
  }
  await page.keyboard.press("Alt+Shift+P");
  assert.equal(
    await page.evaluate(() => document.activeElement?.id ?? ""),
    "paper-trade",
    "Trader shortcut navigation must return to the paper planning section.",
  );

  const calculator = page.getByRole("region", { name: "BANKNIFTY paper risk calculator" });
  for (const [name, value] of [["Quantity", "2"], ["Entry (₹)", "100"], ["Stop loss (₹)", "90"], ["Target (₹)", "130"], ["Total fees (₹)", "5"]]) {
    await calculator.getByRole("spinbutton", { name, exact: true }).fill(value);
  }
  await calculator.getByRole("button", { name: "Calculate paper risk" }).click();
  await calculator.getByText("₹25.00", { exact: true }).waitFor();
  const scenarios = calculator.getByRole("table", { name: "Hypothetical exit outcomes after costs" });
  assert.match(await scenarios.getByRole("row", { name: /Stop loss/ }).textContent(), /-₹25\.00/);
  assert.match(await scenarios.getByRole("row", { name: /Target/ }).textContent(), /₹55\.00/);
  await calculator.getByText("Break-even exit per unit ₹102.50.", {exact: true}).waitFor();
  await calculator.getByRole("textbox", { name: "Journal note" }).fill("Review opening range");
  await calculator.getByRole("button", { name: "Save draft to this tab" }).click();
  await calculator.getByText("Draft saved to this tab.").waitFor();
  await calculator.getByRole("link", { name: "Open Paper Trades" }).click();
  await page.waitForURL(base + "/paper-trades?symbol=BANKNIFTY");
  await page.getByRole("heading", { level: 1, name: "Plan the trade. Record the decision. Review the outcome." }).waitFor();
  await page.getByRole("complementary", { name: "Paper trade lifecycle" }).getByText("Draft", { exact: true }).waitFor();
  const paperWorkflow = page.getByRole("navigation", { name: "BANKNIFTY workflow" });
  assert.equal(await paperWorkflow.getByRole("link", { name: /Paper Trades/ }).getAttribute("aria-current"), "page");
  assert.equal(await paperWorkflow.getByRole("link", { name: /Research/ }).getAttribute("href"), "/research?symbol=BANKNIFTY");
  await page.getByText("Showing this tab's drafts for", { exact: false }).waitFor();
  await page.getByRole("heading", { name: "Plans saved in this tab" }).waitFor();
  await page.getByText("Combined planned risk", { exact: true }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-paper-trades.png`});
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download draft backup" }).click();
  const draftDownload = await downloadPromise;
  const chunks = [];
  for await (const chunk of await draftDownload.createReadStream()) chunks.push(chunk);
  const draftBackup = Buffer.concat(chunks);
  assert.equal(JSON.parse(draftBackup.toString()).drafts[0].note, "Review opening range");
  await page.getByRole("button", { name: "Remove BANKNIFTY draft" }).click();
  await page.getByText("No BANKNIFTY drafts match this selection.", { exact: true }).waitFor();
  await page.getByLabel("Restore draft backup").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: draftBackup });
  await page.getByText("Restored 1 drafts.", { exact: false }).waitFor();
  await page.getByLabel("Restore draft backup").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: draftBackup });
  await page.getByText("Kept 1 existing drafts unchanged.", { exact: false }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Reopen BANKNIFTY draft" }).count(), 1);
  await page.getByLabel("Restore draft backup").setInputFiles({ name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await page.getByText("Backup could not be restored.", { exact: false }).waitFor();
  await page.getByText("Review opening range", { exact: true }).waitFor();
  await page.getByText("Review opening range", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("link", { name: "Reopen BANKNIFTY draft" }).click();
  await calculator.getByRole("textbox", { name: "Journal note" }).waitFor();
  assert.equal(await calculator.getByRole("textbox", { name: "Journal note" }).inputValue(), "Review opening range");
  if (screenshots) await page.screenshot({path: `${screenshots}/after-paper.png`});
  await calculator.getByRole("link", { name: "Open Paper Trades" }).click();
  await page.waitForURL(base + "/paper-trades?symbol=BANKNIFTY");
  await page.getByRole("button", { name: "Remove BANKNIFTY draft" }).click();
  await page.getByText("No BANKNIFTY drafts match this selection.", { exact: true }).waitFor();
  await page.getByRole("navigation", { name: "BANKNIFTY workflow" }).getByRole("link", { name: /Research/ }).click();
  await page.getByRole("heading", { level: 1, name: "Evidence before conviction." }).waitFor();
  await page.getByRole("heading", { name: "Published trade ideas", exact: true }).waitFor();
  await page.getByRole("heading", { name: "One place for the questions that matter." }).waitFor();
  await page.getByRole("heading", { name: "Compare two saved versions" }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-research.png`});

  await page.goto(base + "/trader?broker=NSE%3AINFY");
  const brokerPlanner = page.getByRole("region", {
    name: "NSE:INFY manual cash paper risk calculator",
  });
  await brokerPlanner.getByText("Manual broker-linked cash planner", { exact: true }).waitFor();
  for (const [name, value] of [
    ["Share quantity", "2"],
    ["Entry (₹)", "100"],
    ["Stop loss (₹)", "90"],
    ["Target (₹)", "130"],
    ["Total fees (₹)", "5"],
    ["Slippage per share (₹)", "0"],
  ]) {
    await brokerPlanner.getByRole("spinbutton", { name, exact: true }).fill(value);
  }
  await brokerPlanner.getByRole("button", { name: "Calculate paper risk" }).click();
  await brokerPlanner.getByText("₹25.00", { exact: true }).waitFor();
  const brokerScenarios = brokerPlanner.getByRole("region", {
    name: "Broker-linked hypothetical outcomes",
  });
  assert.match(
    await brokerScenarios.getByRole("row", { name: /Target/ }).textContent(),
    /₹55\.00/,
    "Broker-linked lazy planner must calculate the reviewed target scenario."
  );
  await brokerPlanner.getByRole("textbox", { name: "Journal note" }).fill("Manual cash planner lazy chunk");
  await brokerPlanner.getByRole("button", { name: "Save manual broker draft" }).click();
  await brokerPlanner.getByText(
    "Manual broker-linked draft saved to this browser tab. No market price, fill, broker order or account position was created.",
    { exact: true }
  ).waitFor();
  await page.reload();
  await brokerPlanner.getByText("Manual broker-linked cash planner", { exact: true }).waitFor();
  assert.equal(
    await brokerPlanner.getByRole("textbox", { name: "Journal note" }).inputValue(),
    "Manual cash planner lazy chunk",
    "Broker-linked planner lazy chunk must restore its session-only draft after reload."
  );
  await fit(page);
  await page.goto(base + "/research?symbol=BANKNIFTY&expiry=2026-12-31&strike=60000&option=call");
  const instrumentWorkflow = page.getByRole("navigation", { name: "BANKNIFTY workflow" });
  await instrumentWorkflow.getByRole("link", { name: /Research/ }).waitFor();
  assert.equal(await instrumentWorkflow.getByRole("link", { name: /Research/ }).getAttribute("aria-current"), "page");
  assert.equal(await instrumentWorkflow.getByRole("link", { name: /Option Chain/ }).getAttribute("href"), "/options?symbol=BANKNIFTY&expiry=2026-12-31&strike=60000&option=call");
  assert.equal(await instrumentWorkflow.getByRole("link", { name: /Chart & Plan/ }).getAttribute("href"), "/trader?symbol=BANKNIFTY&expiry=2026-12-31&strike=60000&option=call#paper-trade");
  await page.getByText("No eligible published record currently matches BANKNIFTY.", { exact: false }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-research-instrument.png`});
  const researchTools = page.getByRole("navigation", { name: "Research tools" });
  await researchTools.getByRole("link", { name: /Trade Ideas/ }).click();
  await page.getByRole("heading", { level: 1, name: "Check the trade. Check the risk. Then decide for yourself." }).waitFor();
  await page.getByText("No eligible trade ideas currently match BANKNIFTY.", { exact: true }).waitFor();
  const tradeIdeasWorkflow = page.getByRole("navigation", { name: "BANKNIFTY workflow" });
  assert.equal(await tradeIdeasWorkflow.getByRole("link", { name: /Research/ }).getAttribute("href"), "/research?symbol=BANKNIFTY&expiry=2026-12-31&strike=60000&option=call");
  await fit(page);
  await tradeIdeasWorkflow.getByRole("link", { name: /Research/ }).click();
  await page.getByRole("navigation", { name: "Research tools" }).getByRole("link", { name: /Experts/ }).click();
  await page.getByRole("heading", { level: 1, name: "Know who the idea comes from before you follow it." }).waitFor();
  await page.getByRole("navigation", { name: "BANKNIFTY workflow" }).getByRole("link", { name: /Research/ }).waitFor();
  await page.getByText("No expert profiles are available right now.", { exact: true }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-experts.png`});

  await page.goto(base + "/markets/crypto?symbol=BTCUSD");
  await page.getByRole("heading", { level: 1, name: "Crypto market desk" }).waitFor();
  const liveStreamPanel = page.getByRole("region", { name: "BTCUSD real-time tape" });
  await liveStreamPanel.getByText("Streaming disabled in isolated rehearsal.", { exact: true }).waitFor();
  assert.equal(
    await liveStreamPanel.getByRole("button", { name: "Start live stream", exact: true }).count(),
    0,
    "Isolated rehearsal must remain stronger than the Data Saver live-stream override."
  );
  await fit(page);

  await page.goto(base + "/markets/crypto?symbol=BTCUSD&view=perpetual");
  await page.getByRole("heading", { level: 1, name: "Crypto market desk" }).waitFor();
  const cryptoSegment = page.getByRole("navigation", { name: "Crypto market segment" });
  assert.equal(await cryptoSegment.getByRole("link", { name: /Perpetual/ }).getAttribute("aria-current"), "page");
  await page.getByRole("heading", { name: "BTCUSD", exact: true }).waitFor();
  await page.getByText("Funding rate · absolute", { exact: true }).waitFor();
  await page.getByText("Next funding estimate · absolute", { exact: true }).waitFor();
  await page.getByText("Disabled in isolated rehearsal", { exact: true }).waitFor();
  await page.getByText("Futures mapping not yet activated", { exact: true }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-crypto-perpetual.png`});

  await page.goto(base + "/markets/fx?pair=USDINR");
  await page.getByRole("heading", { level: 1, name: "Forex pair workspace" }).waitFor();
  assert.equal(
    await page.getByRole("navigation", { name: "Forex pair" }).getByRole("link", { name: /USD\/INR/ }).getAttribute("aria-current"),
    "page"
  );
  await page.getByText("External reference data is disabled in the isolated rehearsal.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Calculate paper risk" }).click();
  await page.getByText("₹22.00", { exact: true }).waitFor();
  await page.getByText("Quote currency is already INR; no FX conversion is applied", { exact: false }).waitFor();
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-forex.png`});

  await page.goto(base + "/markets/equities?exchange=NSE&symbol=INFY&timeframe=weekly");
  await page.getByRole("heading", { level: 1, name: "Equity swing workspace" }).waitFor();
  await page.getByText("External market widgets are disabled in the isolated local rehearsal.", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Load external chart" }).count(), 0, "Isolated rehearsal must not expose a user override for external widgets.");
  await page.getByText("Public quote", { exact: true }).waitFor();
  await page.getByText("Broker-scoped only", { exact: true }).waitFor();
  const equityWorkflow = page.getByRole("region", { name: "Chart first. Thesis second. Paper plan before execution." });
  assert.equal(
    await equityWorkflow.getByRole("link", { name: "Research" }).getAttribute("href"),
    "/research?broker=NSE%3AINFY"
  );
  await fit(page);
  if (screenshots) await page.screenshot({path: `${screenshots}/after-equities.png`});

  const publicMobile = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  await publicMobile.goto(base);
  await publicMobile.getByRole("heading", { name: "All major tools, one clear workflow." }).waitFor();
  assert.ok(await publicMobile.locator("html").evaluate(root => root.scrollWidth <= root.clientWidth + 2), "Public layout must fit a 360 px screen");
  await publicMobile.getByRole("link", { name: "Open Markets" }).first().click();
  await publicMobile.waitForURL(base + "/markets");
  await publicMobile.getByRole("heading", { name: "Markets", exact: true }).waitFor();
  await fit(publicMobile);
  if (screenshots) await publicMobile.screenshot({path: `${screenshots}/after-mobile-markets.png`});
  await publicMobile.goto(base + "/markets/crypto?symbol=BTCUSD&view=perpetual");
  await publicMobile.getByRole("heading", { level: 1, name: "Crypto market desk" }).waitFor();
  assert.equal(
    await publicMobile.getByRole("navigation", { name: "Crypto market segment" }).getByRole("link", { name: /Perpetual/ }).getAttribute("aria-current"),
    "page"
  );
  await publicMobile.getByText("Funding rate · absolute", { exact: true }).waitFor();
  await fit(publicMobile);
  if (screenshots) await publicMobile.screenshot({path: `${screenshots}/after-mobile-crypto-perpetual.png`});

  await publicMobile.goto(base + "/markets/fx?pair=USDINR");
  await publicMobile.getByRole("heading", { level: 1, name: "Forex pair workspace" }).waitFor();
  assert.equal(
    await publicMobile.getByRole("navigation", { name: "Forex pair" }).getByRole("link", { name: /USD\/INR/ }).getAttribute("aria-current"),
    "page"
  );
  await publicMobile.getByText("External reference data is disabled in the isolated rehearsal.", { exact: true }).waitFor();
  await publicMobile.getByRole("button", { name: "Calculate paper risk" }).click();
  await publicMobile.getByText("₹22.00", { exact: true }).waitFor();
  await fit(publicMobile);
  if (screenshots) await publicMobile.screenshot({path: `${screenshots}/after-mobile-forex.png`});

  await publicMobile.goto(base + "/markets/equities?exchange=NSE&symbol=INFY&timeframe=weekly");
  await publicMobile.getByRole("heading", { level: 1, name: "Equity swing workspace" }).waitFor();
  await publicMobile.getByText("External market widgets are disabled in the isolated local rehearsal.", { exact: true }).waitFor();
  await publicMobile.getByText("Broker-scoped only", { exact: true }).waitFor();
  await fit(publicMobile);
  if (screenshots) await publicMobile.screenshot({path: `${screenshots}/after-mobile-equities.png`});

  await publicMobile.goto(base + "/paper-trades");
  await publicMobile.getByText("No drafts in this tab.", { exact: true }).waitFor();
  await publicMobile.getByLabel("Restore draft backup").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: draftBackup });
  await publicMobile.getByText("Restored 1 drafts.", { exact: false }).waitFor();
  await publicMobile.getByRole("link", { name: "Reopen BANKNIFTY draft" }).waitFor();
  await fit(publicMobile);
  if (screenshots) await publicMobile.screenshot({path: `${screenshots}/after-mobile-draft-restore.png`});
  await publicMobile.close();
  console.log("Public trading interface: paper example keyboard control, route links and 360 px layout passed.");

  assert.equal((await getJson(page,"/api/development/paper/portfolio")).status,401);
  assert.equal((await getJson(page,"/api/development/publication-evidence?id="+fixtures.publicationIds[0])).status,401);
  await signIn(page,"reader");
  await page.getByLabel("Display name",{exact:true}).fill("Disposable profile");
  await page.getByRole("button",{name:"Save profile",exact:true}).click();
  await page.getByText("Profile saved.",{exact:true}).waitFor();
  // Actual authenticated API negative tests, not just anonymous edge probes.
  const endpoint=base+"/api/development/profile";
  const before=await getJson(page,"/api/development/profile");
  assert.equal(before.status,200);
  for(const [headers,body,status] of [
    [{origin:"https://invalid.example","content-type":"application/json"},'{"display_name":"Denied"}',403],
    [{"content-type":"application/json"},'{"display_name":"Denied"}',403],
    [{origin:base,"content-type":"text/plain"},'{"display_name":"Denied"}',415],
    [{origin:base,"content-type":"application/json"},'{',400],
    [{origin:base,"content-type":"application/json"},JSON.stringify({display_name:"Denied",id:"00000000-0000-4000-8000-000000000000"}),400],
    [{origin:base,"content-type":"application/json"},JSON.stringify({display_name:"x".repeat(3000)}),413]
  ]){
    const denied=await page.request.post(endpoint,{headers,data:body});
    assert.equal(denied.status(),status);
    assert.match(denied.headers()["cache-control"],/no-store/);
  }
  assert.deepEqual(await getJson(page,"/api/development/profile"),before);
  console.log("Authenticated private API security: foreign/missing origin, media type, malformed body, owner injection and oversized body denied without profile changes.");
  publishConsentFixture(1);
  await page.goto(base+"/development/onboarding");
  await page.getByText("Display name saved.",{exact:true}).waitFor();
  await page.getByText("Review and acknowledge the current version.",{exact:true}).waitFor();
  await page.getByRole("link",{name:"Open consent rehearsal"}).click();
  const ack=page.getByLabel("I have read this development test document.");
  assert.equal(await ack.isChecked(),false);
  await ack.check();
  await page.getByRole("button",{name:"Record test acknowledgement"}).click();
  await page.getByText(/Version development-rehearsal-v1 acknowledged at/).waitFor();
  await page.goto(base+"/development/onboarding");
  await page.getByText("Your development setup is complete.",{exact:true}).waitFor();
  publishConsentFixture(2);
  await page.goto(base+"/development/consent");
  await page.getByText(/You are reviewing a revised rehearsal document/).waitFor();
  assert.equal(await ack.isChecked(),false);
  await ack.check();
  await page.getByRole("button",{name:"Record test acknowledgement"}).click();
  await page.getByText(/Version development-rehearsal-v2 acknowledged at/).waitFor();
  await page.reload();
  await page.getByText(/Version development-rehearsal-v2 acknowledged at/).waitFor();
  verifyConsentReceipts(fixtures);
  await page.goto(base+"/development");
  await page.getByRole("link",{name:"Open development opportunities"}).click();
  const longChoice=page.getByLabel("Compare Fixture reviewed long");
  const shortChoice=page.getByLabel("Compare Fixture reviewed short");
  await tabTo(page,longChoice);
  await page.keyboard.press("Space");assert.equal(await longChoice.isChecked(),true);
  await tabTo(page,shortChoice);
  await page.keyboard.press("Space");assert.equal(await shortChoice.isChecked(),true);
  assert.equal(await page.getByText("Fixture hidden draft",{exact:true}).count(),0);
  await tabTo(page,page.getByRole("button",{name:"Compare selected opportunities"}));
  await page.keyboard.press("Enter");
  await page.getByRole("table").waitFor();
  assert.equal(await page.getByRole("columnheader").count(),3);
  assert.equal(await page.getByRole("row",{name:/Broker performance/}).getByText("Not available",{exact:true}).count(),2);
  await page.getByRole("link",{name:"Fixture reviewed long",exact:true}).click();
  await page.getByRole("heading",{name:"Evidence Passport"}).waitFor();
  const visibleHash=await page.locator("article code").first().innerText();
  assert.match(visibleHash,/^[a-f0-9]{64}$/);
  const manifestPath="/api/development/publication-evidence?id="+fixtures.publicationIds[0];
  const evidenceResponse=await page.request.get(base+manifestPath);
  assert.equal(evidenceResponse.status(),200);
  assert.match(evidenceResponse.headers()["cache-control"],/no-store/);
  assert.match(evidenceResponse.headers()["content-disposition"],/attachment/);
  const [evidenceDownload]=await Promise.all([page.waitForEvent("download"),page.getByRole("link",{name:"Download reviewed snapshot audit (JSON)"}).click()]);
  const manifest=JSON.parse(await readFile(await evidenceDownload.path(),"utf8"));
  assert.equal(manifest.manifestVersion,"development-publication-manifest-v1");
  assert.equal(manifest.independentlyAuthenticated,false);assert.equal(manifest.publicPerformanceAllowed,false);
  const snapshot=manifest.snapshot;
  assert.equal(snapshot.id,fixtures.publicationIds[0]);
  assert.deepEqual(Object.keys(snapshot).sort(),["id","expert_application_id","author_name","title","symbol","thesis","risks","published_at","paper_market","paper_direction"].sort());
  const fingerprint=createHash("sha256").update(JSON.stringify([manifest.provenance.methodologyVersion,snapshot.id.toLowerCase(),snapshot.expert_application_id.toLowerCase(),snapshot.published_at,snapshot.author_name,snapshot.title,snapshot.symbol,snapshot.thesis,snapshot.risks,snapshot.paper_market,snapshot.paper_direction])).digest("hex");
  assert.equal(fingerprint,visibleHash);assert.equal(manifest.provenance.contentSha256,visibleHash);
  assert.equal((await getJson(page,manifestPath+"&extra=1")).status,400);
  const lab=page.getByRole("region",{name:"Stress Lab — what-if tests"});
  await lab.getByLabel("Assumed entry price").fill("100");
  await lab.getByLabel("Assumed exit price").fill("110");
  await lab.getByLabel("Quantity (whole shares)").fill("10");
  await lab.getByLabel("Assumed total costs").fill("5");
  await lab.getByLabel("Adverse price change").fill("100");
  await tabTo(page,lab.getByRole("button",{name:"Calculate scenarios"}));
  await page.keyboard.press("Enter");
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
  await mobile.goto(base+"/development/consent");
  assert.equal(await mobile.getByLabel("I have read this development test document.").isChecked(),false);
  await mobile.goto(base+"/development/expert");
  await mobile.getByLabel("Applicant name").fill("Fixture mobile applicant");
  await mobile.getByLabel("Registration category").selectOption("research_analyst");
  await mobile.getByLabel("Registration number").fill("TEST-MOBILE-001");
  await mobile.getByLabel("Disclosure and conflicts").fill("Disposable development disclosure, not a real registration.");
  await mobile.getByRole("button",{name:"Submit for review"}).click();
  await mobile.getByRole("heading",{name:"Awaiting review"}).waitFor();
  await mobile.reload();
  await mobile.getByText("TEST-MOBILE-001",{exact:true}).waitFor();
  const deniedReview=await mobile.goto(base+"/development/expert/review");
  assert.equal(deniedReview.status(),404);
  verifyConsentReceipts(fixtures);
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
  // Use the same authenticated peer at tablet, narrow reflow and desktop sizes.
  // This is viewport reflow coverage, not a claim of screen reader or browser zoom certification.
  for(const width of [768,320,1024]){
    await mobile.setViewportSize({width,height:900});
    await fit(mobile);
    assert.equal(await mobile.getByRole("main").count(),1);
    assert.equal(await mobile.getByRole("heading",{level:1}).count(),1);
    assert.ok(await mobile.getByRole("heading",{name:"Stress Lab — what-if tests"}).isVisible());
  }
  await mobile.setViewportSize({width:375,height:760});
  withdrawFixture(fixtures);
  assert.equal((await getJson(page,manifestPath)).status,404);
  assert.equal((await getJson(mobile,manifestPath)).status,404);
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
  const reviewer=await browser.newPage();
  await signIn(reviewer,"reviewer");
  await reviewer.goto(base+"/development/expert/review");
  await reviewer.getByText(/Verify this session with your authenticator to open the queue/).waitFor();
  assert.equal(await reviewer.getByRole("button",{name:"Approve",exact:true}).count(),0);
  await reviewer.getByRole("link",{name:"Open account security"}).click();
  await reviewer.getByRole("button",{name:"Add authenticator",exact:true}).click();
  const material=reviewer.locator("div").filter({has:reviewer.getByText("Authenticator setup code",{exact:true})}).locator("code").last();
  await material.waitFor();
  const secret=await material.textContent();
  if(!secret)throw Error("Disposable authenticator secret unavailable.");
  // Avoid a boundary-crossing code on slow CI. Never print or attach the secret.
  const elapsed=Date.now()%30000;if(elapsed>25000)await delay(30000-elapsed+250);
  await reviewer.getByLabel("6-digit authenticator code").fill(fixtureTotp(secret));
  await reviewer.getByRole("button",{name:"Verify app",exact:true}).click();
  await reviewer.getByText("Authenticator verified.",{exact:true}).waitFor();

  // Re-challenge the already-AAL2 session through the same real local Supabase
  // TOTP factor. Broker freshness must not dead-end after the 10-minute window.
  await reviewer.goto(base+"/development/security?reauth=broker");
  await reviewer.getByText("Broker actions require a TOTP verification from the last 10 minutes.",{exact:true}).waitFor();
  await reviewer.getByRole("button",{name:"Refresh verification",exact:true}).click();
  await reviewer.getByLabel("6-digit authenticator code").fill(fixtureTotp(secret));
  await reviewer.getByRole("button",{name:"Verify app",exact:true}).click();
  await reviewer.waitForURL(base+"/development/brokers");
  await reviewer.getByRole("heading",{name:"Connect Zerodha without enabling order submission."}).waitFor();

  await reviewer.goto(base+"/development/expert/review");
  const application=reviewer.getByRole("region",{name:"Fixture mobile applicant"});
  await application.getByLabel("Reason visible to the applicant").fill("Disposable reviewer checked test registration.");
  await application.getByRole("button",{name:"Approve",exact:true}).click();
  await reviewer.getByRole("alert").filter({hasText:"Approval also requires"}).waitFor();
  await application.getByLabel("Reason visible to the applicant").fill("Disposable reviewer checked test registration.");
  await application.getByLabel("I checked the registration and disclosure.").check();
  await application.getByRole("button",{name:"Approve",exact:true}).click();
  await application.getByRole("button",{name:"Suspend approval",exact:true}).waitFor();
  await mobile.goto(base+"/development/expert");
  await mobile.getByRole("heading",{name:"Approved",exact:true}).waitFor();
  await mobile.goto(base+"/development/opportunities/manage");
  const draft=mobile.getByRole("region",{name:"New opportunity"});
  await draft.getByLabel("Title",{exact:true}).fill("Fixture browser publication");
  await draft.getByLabel("Symbol",{exact:true}).fill("TEST-BROWSER");
  await draft.getByLabel("Thesis",{exact:true}).fill("Disposable reviewed thesis from browser.");
  await draft.getByLabel("Risks",{exact:true}).fill("Disposable risk for review only.");
  await draft.locator('select[name="paperMarket"]').selectOption("NSE");
  await draft.locator('select[name="paperDirection"]').selectOption("long");
  await draft.getByRole("button",{name:"Save new draft",exact:true}).click();
  const saved=mobile.getByRole("region",{name:"Fixture browser publication"});
  await saved.getByRole("button",{name:"Submit for review",exact:true}).click();
  await saved.getByText("Status: Awaiting review",{exact:true}).waitFor();
  assert.equal(await saved.getByRole("button",{name:"Save changes",exact:true}).count(),0);
  await page.goto(base+"/development/opportunities");
  assert.equal(await page.getByText("Fixture browser publication",{exact:true}).count(),0);
  await reviewer.goto(base+"/development/opportunities/review");
  const submitted=reviewer.getByRole("region",{name:"Fixture browser publication"});
  await submitted.getByLabel("Reason visible to the author").fill("Disposable independent review approved.");
  await submitted.getByRole("button",{name:"Approve and publish",exact:true}).click();
  await reviewer.getByText("Changes saved.",{exact:true}).waitFor();
  await page.goto(base+"/development/opportunities");
  await page.getByLabel("Compare Fixture browser publication").waitFor();
  await reviewer.goto(base+"/development/expert/review");
  await application.getByLabel("Reason visible to the applicant").fill("Disposable reviewer suspension test.");
  await application.getByRole("button",{name:"Suspend approval",exact:true}).click();
  // Observe the committed reviewer decision before navigating the independent reader.
  await application.getByText("suspended",{exact:true}).waitFor();
  assert.equal(await application.getByRole("button",{name:"Suspend approval",exact:true}).count(),0);
  await mobile.goto(base+"/development/expert");
  await mobile.getByRole("heading",{name:"Suspended",exact:true}).waitFor();
  await page.goto(base+"/development/opportunities");
  assert.equal(await page.getByLabel("Compare Fixture browser publication").count(),0);
  await mobile.goto(base+"/development/opportunities/manage");
  assert.equal(await mobile.getByRole("region",{name:"New opportunity"}).count(),0);
  const outsider=await browser.newPage();
  await signIn(outsider,"outsider");
  await outsider.goto(base+"/development/experts");
  await outsider.waitForURL(base+"/development");
  assert.ok([401,403].includes((await getJson(outsider,manifestPath)).status));
  console.log("Isolated authenticated desktop/mobile product journeys passed: versioned consent, re-consent, profile onboarding, expert application, real reviewer TOTP, approval, publication, suspension, comparison, fingerprint, authorized manifest download and withdrawal denial, keyboard selection/calculation and 320/768/1024 reflow, stress, journal persistence, quote-gated open/close, nonzero audit export, peer isolation, withdrawal, revocation and unapproved-user denial.");
}finally{await browser.close();}
