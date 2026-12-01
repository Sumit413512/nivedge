import type { Metadata } from "next";
import Link from "next/link";

import { indianOptionsUnderlyings } from "@/domain/options-market-data";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import {
  getZerodhaReadiness,
  invokeZerodhaEdge,
  parseZerodhaOptionChainSnapshot,
  verifiedDevelopmentAccessToken,
  type ZerodhaConnectionStatus
} from "@/modules/brokers/zerodha-edge-server";
import {
  readExpiry,
  readOptionSide,
  readUnderlying
} from "@/modules/options/instrument-context";
import type { OptionsWorkspaceReadModel } from "@/modules/options/option-chain-read-model";
import { createDisconnectedOptionsSnapshot } from "@/modules/options/workspace-selection";
import { projectDevelopmentZerodhaOptionChain } from "@/modules/options/development-zerodha-workspace";
import { OptionsWorkspace } from "@/app/options/options-workspace";
import styles from "./development-options.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Development Zerodha Options",
  description: "Protected user-scoped Zerodha Option Chain workspace for NIVEDGE development.",
  robots: { index: false, follow: false }
};

function disconnectedModel(
  underlying: (typeof indianOptionsUnderlyings)[number],
  brokerConnected: boolean
): OptionsWorkspaceReadModel {
  return {
    supportedUnderlyings: indianOptionsUnderlyings,
    marketDataConnected: false,
    brokerConnected,
    snapshot: createDisconnectedOptionsSnapshot(underlying)
  };
}

function edgeErrorMessage(error: string | undefined): string {
  switch (error) {
    case "fresh_aal2_required":
      return "Refresh authenticator verification before reading the broker Option Chain.";
    case "not_connected":
      return "Connect Zerodha before requesting the broker Option Chain.";
    case "reauthorization_required":
      return "The Zerodha session expired or was revoked. Connect Zerodha again.";
    case "provider_revocation_pending":
      return "Broker reads are blocked while Zerodha revocation is pending.";
    case "option_chain_contracts_unavailable":
      return "No paired CE/PE contracts are available for this underlying and expiry in the current Kite instrument master.";
    case "rate_limited":
      return "Zerodha rate-limited this snapshot. NIVEDGE does not retry or poll automatically.";
    case "provider_response_invalid":
      return "Zerodha returned a snapshot that failed NIVEDGE validation.";
    default:
      return "The user-scoped Zerodha Option Chain snapshot is unavailable.";
  }
}

export default async function DevelopmentOptionsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { client, userId } = await getApprovedDevelopmentAccount();
  const params = await searchParams;
  const underlying = readUnderlying(params.symbol) ?? "NIFTY";
  const expiry = readExpiry(params.expiry);
  const strikeValue =
    typeof params.strike === "string" &&
    /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike)
      ? Number(params.strike)
      : 0;
  const strike = expiry && Number.isFinite(strikeValue) && strikeValue > 0
    ? strikeValue
    : undefined;
  const optionSide = strike ? readOptionSide(params.option) : undefined;

  const [readiness, verified] = await Promise.all([
    getZerodhaReadiness(),
    verifiedDevelopmentAccessToken(client, userId)
  ]);

  let connection: ZerodhaConnectionStatus | null = null;
  let model = disconnectedModel(underlying, false);
  let status: "configuration" | "session" | "disconnected" | "step_up" | "unavailable" | "stale" | "future" | "fresh" =
    readiness.runtimeReady ? "session" : "configuration";
  let detail = readiness.runtimeReady
    ? "A verified Development session is required before broker data can be read."
    : "The Zerodha read-only control plane is not configured in this environment.";
  let snapshotAgeMs: number | null = null;

  if (readiness.runtimeReady && verified) {
    const connectionResult = await invokeZerodhaEdge("status", verified.accessToken);
    const connectionBody = connectionResult.body as ZerodhaConnectionStatus | { error?: string } | null;
    if (connectionResult.ok && connectionBody && "connected" in connectionBody) {
      connection = connectionBody;
    }

    if (!connection?.connected) {
      status = "disconnected";
      detail = connection?.state === "revocation_pending"
        ? "Broker reads remain disabled while Zerodha revocation is pending."
        : "Connect Zerodha from the Development broker workspace to load a user-scoped Option Chain.";
    } else if (!verified.freshTotp) {
      model = disconnectedModel(underlying, true);
      status = "step_up";
      detail = "The broker is connected, but this browser needs a fresh authenticator challenge before market data can be read.";
    } else {
      model = disconnectedModel(underlying, true);
      const chainResult = await invokeZerodhaEdge(
        "option-chain",
        verified.accessToken,
        {
          underlying,
          ...(expiry ? { expiry } : {})
        }
      );

      if (!chainResult.ok) {
        status = "unavailable";
        const body = chainResult.body as { error?: string } | null;
        detail = edgeErrorMessage(body?.error);
      } else {
        const snapshot = parseZerodhaOptionChainSnapshot(chainResult.body);
        if (!snapshot || snapshot.chain.underlying !== underlying ||
            (expiry && snapshot.chain.expiry !== expiry)) {
          status = "unavailable";
          detail = "The broker Option Chain response did not match the selected contract scope and was rejected.";
        } else {
          const projected = projectDevelopmentZerodhaOptionChain(
            snapshot.chain,
            new Date().toISOString()
          );
          model = projected.model;
          snapshotAgeMs = projected.ageMs;
          status = projected.status;
          detail = projected.status === "fresh"
            ? "Fresh user-scoped Zerodha snapshot. Coverage is bounded to the selected strike window; PCR and Max Pain remain unavailable."
            : projected.status === "stale"
              ? "The broker Option Chain is older than the 30-second Development freshness policy and is hidden from the live workspace."
              : "The broker Option Chain timestamp is outside the allowed future-skew window and is hidden from the live workspace.";
        }
      }
    }
  }

  return (
    <main id="main-content" className={styles.page}>
      <section className={styles.developmentBoundary} aria-label="Development Option Chain boundary">
        <div>
          <p className={styles.eyebrow}>Protected Development workspace</p>
          <h1>Zerodha-backed Options</h1>
          <p>{detail}</p>
        </div>
        <div className={styles.boundaryActions}>
          {status === "step_up" ? (
            <Link href="/development/security?reauth=broker">Refresh authenticator</Link>
          ) : null}
          {status === "disconnected" || status === "configuration" ? (
            <Link href="/development/brokers">Open broker connections</Link>
          ) : null}
          <Link href="/development">Development home</Link>
        </div>
        <dl className={styles.boundaryFacts}>
          <div><dt>Broker</dt><dd>{connection?.connected ? "Zerodha connected" : "Unavailable"}</dd></div>
          <div><dt>Freshness</dt><dd>{status === "fresh" && snapshotAgeMs !== null ? `${Math.round(snapshotAgeMs / 1000)}s old` : status}</dd></div>
          <div><dt>Coverage</dt><dd>Partial / nearest 31 strikes</dd></div>
          <div><dt>Orders</dt><dd>Disabled</dd></div>
        </dl>
        <p className={styles.disclosure}>
          This route uses the connected Development account&apos;s broker data. It is not a public or platform-wide licensed feed,
          does not prove complete-chain coverage, and never enables live order submission.
        </p>
      </section>

      <OptionsWorkspace
        model={model}
        underlying={underlying}
        requestedExpiry={expiry}
        requestedStrike={strike}
        requestedOptionSide={optionSide}
        optionsPath="/development/options"
        brokersPath="/development/brokers"
      />
    </main>
  );
}
