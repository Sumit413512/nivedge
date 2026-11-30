import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(expectedMessage.test(thrown.message), `Unexpected TypeError message: ${thrown.message}`);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-order-draft-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--ignoreConfig"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Canonical order test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { createCanonicalOrderDraft } = require(join(tempDir, "execution.js"));
  const { sameCanonicalInstrumentIdentity } = require(join(tempDir, "broker.js"));

  const base = {
    instrument: {
      market: "NSE",
      symbol: " INFY ",
      instrumentId: " NSE_EQ|INE009A01021 ",
      brokerInstrumentId: " 1594 "
    },
    side: "buy",
    quantity: 10,
    orderType: "market",
    productType: "delivery",
    validity: "day"
  };

  const market = createCanonicalOrderDraft(base);
  assert(market.instrument.symbol === "INFY", "Instrument symbol should be normalized.");
  assert(
    market.instrument.instrumentId === "NSE_EQ|INE009A01021",
    "Canonical instrument ID should be normalized."
  );
  assert(
    market.instrument.brokerInstrumentId === "1594",
    "Broker instrument ID should be normalized when present."
  );

  const optionDraft = createCanonicalOrderDraft({
    ...base,
    instrument: {
      market: "NFO",
      symbol: "NIFTY26DEC22000CE",
      instrumentId: "NFO:NIFTY26DEC22000CE",
      brokerInstrumentId: " 12345 ",
      optionContract: {
        kind: "option",
        underlying: " NIFTY ",
        expiry: "2026-12-31",
        strike: 22000,
        optionSide: "call"
      }
    }
  });
  assert(
    optionDraft.instrument.optionContract?.underlying === "NIFTY" &&
      optionDraft.instrument.optionContract?.expiry === "2026-12-31" &&
      optionDraft.instrument.optionContract?.strike === 22000 &&
      optionDraft.instrument.optionContract?.optionSide === "call",
    "Canonical option contract identity must be normalized and retained."
  );
  for (const optionContract of [
    { ...optionDraft.instrument.optionContract, expiry: "2026-02-30" },
    { ...optionDraft.instrument.optionContract, strike: 0 },
    { ...optionDraft.instrument.optionContract, optionSide: "ce" }
  ]) {
    assertTypeError(
      () => createCanonicalOrderDraft({
        ...base,
        instrument: {
          ...optionDraft.instrument,
          optionContract
        }
      }),
      /optionContract|valid YYYY-MM-DD/
    );
  }
  assertTypeError(
    () => createCanonicalOrderDraft({
      ...base,
      instrument: {
        ...base.instrument,
        optionContract: optionDraft.instrument.optionContract
      }
    }),
    /requires an options market/
  );
  assert(
    sameCanonicalInstrumentIdentity(
      optionDraft.instrument,
      { ...optionDraft.instrument, optionContract: { ...optionDraft.instrument.optionContract } }
    ),
    "Equivalent option contracts must preserve canonical instrument equality."
  );
  for (const drift of [
    { expiry: "2027-01-28" },
    { strike: 22100 },
    { optionSide: "put" }
  ]) {
    assert(
      !sameCanonicalInstrumentIdentity(
        optionDraft.instrument,
        {
          ...optionDraft.instrument,
          optionContract: { ...optionDraft.instrument.optionContract, ...drift }
        }
      ),
      "Expiry, strike or option-side drift must change canonical instrument identity."
    );
  }

  const limit = createCanonicalOrderDraft({
    ...base,
    orderType: "limit",
    limitPrice: 1500.25
  });
  assert(limit.limitPrice === 1500.25, "Limit order should preserve validated limit price.");

  const stopMarket = createCanonicalOrderDraft({
    ...base,
    orderType: "stop_market",
    triggerPrice: 1490
  });
  assert(
    stopMarket.triggerPrice === 1490,
    "Stop-market order should preserve validated trigger price."
  );

  const stopLimit = createCanonicalOrderDraft({
    ...base,
    orderType: "stop_limit",
    triggerPrice: 1490,
    limitPrice: 1488
  });
  assert(
    stopLimit.triggerPrice === 1490 && stopLimit.limitPrice === 1488,
    "Stop-limit order should require and preserve both trigger and limit prices."
  );

  for (const quantity of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    0,
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1
  ]) {
    assertTypeError(
      () => createCanonicalOrderDraft({ ...base, quantity }),
      /quantity must be a positive safe integer/
    );
  }

  for (const side of ["hold", "", "BUY"]) {
    assertTypeError(
      () => createCanonicalOrderDraft({ ...base, side }),
      /side is not supported/
    );
  }

  for (const productType of ["cash", "", "DELIVERY"]) {
    assertTypeError(
      () => createCanonicalOrderDraft({ ...base, productType }),
      /productType is not supported/
    );
  }

  for (const validity of ["gtc", "", "DAY"]) {
    assertTypeError(
      () => createCanonicalOrderDraft({ ...base, validity }),
      /validity is not supported/
    );
  }

  const ioc = createCanonicalOrderDraft({ ...base, validity: "ioc" });
  assert(ioc.validity === "ioc", "IOC validity should remain explicit in the canonical order.");

  for (const marketCode of ["", "NASDAQ", "nse"]) {
    assertTypeError(
      () =>
        createCanonicalOrderDraft({
          ...base,
          instrument: { ...base.instrument, market: marketCode }
        }),
      /instrument\.market is not supported/
    );
  }

  for (const field of ["symbol", "instrumentId"]) {
    assertTypeError(
      () =>
        createCanonicalOrderDraft({
          ...base,
          instrument: { ...base.instrument, [field]: "   " }
        }),
      new RegExp(`instrument\\.${field} is required`)
    );
  }

  assertTypeError(
    () =>
      createCanonicalOrderDraft({
        ...base,
        instrument: { ...base.instrument, brokerInstrumentId: "   " }
      }),
    /instrument\.brokerInstrumentId is required/
  );

  for (const invalidPrice of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    0,
    -1
  ]) {
    assertTypeError(
      () =>
        createCanonicalOrderDraft({
          ...base,
          orderType: "limit",
          limitPrice: invalidPrice
        }),
      /limitPrice must be a finite number greater than zero/
    );
    assertTypeError(
      () =>
        createCanonicalOrderDraft({
          ...base,
          orderType: "stop_market",
          triggerPrice: invalidPrice
        }),
      /triggerPrice must be a finite number greater than zero/
    );
  }

  assertTypeError(
    () => createCanonicalOrderDraft({ ...base, limitPrice: 100 }),
    /limitPrice must not be supplied for orderType=market/
  );
  assertTypeError(
    () => createCanonicalOrderDraft({ ...base, triggerPrice: 100 }),
    /triggerPrice must not be supplied for orderType=market/
  );
  assertTypeError(
    () => createCanonicalOrderDraft({ ...base, orderType: "limit" }),
    /limitPrice must be a finite number greater than zero/
  );
  assertTypeError(
    () =>
      createCanonicalOrderDraft({
        ...base,
        orderType: "limit",
        limitPrice: 100,
        triggerPrice: 99
      }),
    /triggerPrice must not be supplied for orderType=limit/
  );
  assertTypeError(
    () => createCanonicalOrderDraft({ ...base, orderType: "stop_market" }),
    /triggerPrice must be a finite number greater than zero/
  );
  assertTypeError(
    () =>
      createCanonicalOrderDraft({
        ...base,
        orderType: "stop_market",
        limitPrice: 100,
        triggerPrice: 99
      }),
    /limitPrice must not be supplied for orderType=stop_market/
  );
  assertTypeError(
    () =>
      createCanonicalOrderDraft({
        ...base,
        orderType: "stop_limit",
        triggerPrice: 99
      }),
    /limitPrice must be a finite number greater than zero/
  );
  assertTypeError(
    () =>
      createCanonicalOrderDraft({
        ...base,
        orderType: "stop_limit",
        limitPrice: 100
      }),
    /triggerPrice must be a finite number greater than zero/
  );

  console.log(
    "Canonical order draft tests passed: equity and durable option-contract identity, drift detection, quantity, validity, order-type pricing, side and product invariants verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
