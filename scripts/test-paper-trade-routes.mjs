import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-trade-routes-v2-")
);

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const outputDir = join(tempDir, "out");
  const testTsconfig = join(tempDir, "tsconfig.json");

  writeFileSync(
    testTsconfig,
    JSON.stringify(
      {
        extends: resolve("tsconfig.json"),
        compilerOptions: {
          noEmit: false,
          incremental: false,
          module: "nodenext",
          moduleResolution: "nodenext",
          outDir: outputDir,
          rootDir: resolve("src"),
          plugins: []
        },
        include: [
          resolve("src/modules/paper-trading/route-controller.ts"),
          resolve("src/modules/paper-trading/in-memory-repository.ts"),
          resolve("src/modules/paper-trading/in-memory-journal-repository.ts")
        ],
        exclude: [resolve("node_modules")]
      },
      null,
      2
    )
  );

  const compile = spawnSync(
    tscBinary,
    ["--project", testTsconfig],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Paper Trade route-controller compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    loadPaperTradesRoute,
    loadPaperTradeDetailRoute
  } = require(
    join(outputDir, "modules", "paper-trading", "route-controller.js")
  );
  const {
    InMemoryPaperTradingRepository
  } = require(
    join(outputDir, "modules", "paper-trading", "in-memory-repository.js")
  );
  const {
    InMemoryPaperJournalRepository
  } = require(
    join(
      outputDir,
      "modules",
      "paper-trading",
      "in-memory-journal-repository.js"
    )
  );

  let blockedIdentityCalls = 0;
  let blockedClockCalls = 0;
  const blockedRuntime = {
    source: {
      status: "persistence_unavailable",
      reason: "environment_unverified"
    },
    async loadVerifiedIdentity() {
      blockedIdentityCalls += 1;
      throw new Error(
        "Auth must not run while Paper Trade persistence is unverified."
      );
    },
    now() {
      blockedClockCalls += 1;
      throw new Error(
        "Clock must not run while Paper Trade persistence is unverified."
      );
    }
  };

  const blockedPortfolio = await loadPaperTradesRoute(blockedRuntime);
  assert(
    blockedPortfolio.status === "persistence_unavailable" &&
      blockedPortfolio.reason === "environment_unverified",
    "Blocked list route must preserve the explicit persistence gate."
  );
  const blockedDetail = await loadPaperTradeDetailRoute(
    blockedRuntime,
    "paper-request-does-not-matter"
  );
  assert(
    blockedDetail.status === "persistence_unavailable",
    "Blocked detail route must preserve the explicit persistence gate."
  );
  assert(
    blockedIdentityCalls === 0 && blockedClockCalls === 0,
    "Persistence-unavailable routes must return before Auth or clock access."
  );

  const tradingRepository = new InMemoryPaperTradingRepository();
  const journalRepository = new InMemoryPaperJournalRepository();
  const readySource = {
    status: "ready",
    tradingRepository,
    journalRepository,
    marketData: { status: "unavailable" },
    portfolioPolicy: {
      methodologyVersion: "paper-route-mark-v1",
      freshnessPolicy: {
        policyReference: "paper-route-freshness-v1",
        maxAgeMs: 300_000,
        maxFutureSkewMs: 1_000
      }
    }
  };

  let identityCalls = 0;
  let clockCalls = 0;
  const verifiedIdentity = {
    userId: "route-user-001",
    email: "trader@example.com",
    assuranceLevel: "aal1",
    authenticationMethods: [
      { method: "password", timestamp: 1 }
    ],
    appMetadata: {
      role: "trader",
      must_not_flow: "private-metadata"
    }
  };
  const readyRuntime = {
    source: readySource,
    async loadVerifiedIdentity() {
      identityCalls += 1;
      return verifiedIdentity;
    },
    now() {
      clockCalls += 1;
      return "2026-10-06T12:30:00+05:30";
    }
  };

  const readyPortfolio = await loadPaperTradesRoute(readyRuntime);
  assert(
    readyPortfolio.status === "ok" &&
      readyPortfolio.marketDataStatus === "unavailable" &&
      readyPortfolio.portfolio.openTrades.length === 0 &&
      readyPortfolio.portfolio.closedTrades.length === 0,
    "Ready list route must load the real owner-scoped empty repositories without synthesizing trades."
  );
  assert(
    identityCalls === 1 && clockCalls === 1,
    "Ready list route must verify identity once and read the portfolio clock once."
  );

  const missingDetail = await loadPaperTradeDetailRoute(
    readyRuntime,
    "missing-paper-request"
  );
  assert(
    missingDetail.status === "not_found",
    "Unknown owner-scoped detail must stay non-leaky not_found."
  );
  assert(
    identityCalls === 2 && clockCalls === 1,
    "Detail route must verify identity but must not read the portfolio mark clock."
  );

  let unauthenticatedClockCalls = 0;
  const unauthenticatedRuntime = {
    source: readySource,
    async loadVerifiedIdentity() {
      return null;
    },
    now() {
      unauthenticatedClockCalls += 1;
      return "2026-10-06T12:30:00+05:30";
    }
  };
  const unauthenticatedPortfolio = await loadPaperTradesRoute(
    unauthenticatedRuntime
  );
  assert(
    unauthenticatedPortfolio.status === "authentication_required" &&
      unauthenticatedClockCalls === 0,
    "Unauthenticated list route must fail before clock or portfolio access."
  );
  const unauthenticatedDetail = await loadPaperTradeDetailRoute(
    unauthenticatedRuntime,
    "missing-paper-request"
  );
  assert(
    unauthenticatedDetail.status === "authentication_required" &&
      unauthenticatedClockCalls === 0,
    "Unauthenticated detail route must remain authentication_required without clock access."
  );

  const controllerSource = readFileSync(
    "src/modules/paper-trading/route-controller.ts",
    "utf8"
  );
  const runtimeSource = readFileSync(
    "src/modules/paper-trading/route-runtime.ts",
    "utf8"
  );
  const listPage = readFileSync(
    "src/app/paper-trades/page.tsx",
    "utf8"
  );
  const detailPage = readFileSync(
    "src/app/paper-trades/[requestId]/page.tsx",
    "utf8"
  );
  const header = readFileSync(
    "src/components/site-header.tsx",
    "utf8"
  );

  assert(
    controllerSource.includes(
      "createPaperTradeReadScopeFromVerifiedIdentity"
    ) &&
      !controllerSource.includes("{ userId: identity.userId }"),
    "Route controller must use the single verified owner-scope adapter instead of duplicating identity conversion."
  );
  assert(
    runtimeSource.includes('reason: "environment_unverified"') &&
      runtimeSource.includes("await import(") &&
      runtimeSource.includes("getVerifiedIdentity") &&
      !runtimeSource.startsWith(
        'import { getVerifiedIdentity'
      ),
    "Current route runtime must stay environment-gated and lazily load Auth only after persistence becomes ready."
  );

  for (const forbidden of [
    "InMemoryPaperTradingRepository",
    "InMemoryPaperJournalRepository",
    "createSupabaseServerClient",
    "service_role",
    "SUPABASE_SERVICE_ROLE_KEY"
  ]) {
    assert(
      !runtimeSource.includes(forbidden),
      `Production Paper Trade route runtime must not activate fake or privileged persistence: ${forbidden}`
    );
  }

  for (const source of [listPage, detailPage]) {
    assert(
      !/userId\s*=|searchParams.*user|query.*user/i.test(source),
      "Paper Trade routes must never choose ownership from URL/query/user-controlled input."
    );
  }
  assert(
    listPage.includes("PaperTradePortfolioRouteState") &&
      detailPage.includes("PaperTradeDetailRouteState") &&
      listPage.includes("PaperTradeAuthenticationRequiredState") &&
      detailPage.includes("PaperTradeAuthenticationRequiredState"),
    "Mounted routes must reuse the shared Paper Trade route-state presentation."
  );
  assert(
    header.includes('["Paper Trades", "/paper-trades"]'),
    "Primary navigation must expose the mounted Paper Trades route."
  );

  console.log(
    "Paper Trade route tests passed: persistence-first gating, verified owner scope, lazy Auth activation, authentication-required state, owner-scoped detail masking, no fake repositories and mounted route/navigation wiring verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
