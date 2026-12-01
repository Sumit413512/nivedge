import type { Metadata } from "next";
import Link from "next/link";
import { indianOptionsUnderlyings } from "@/domain/options-market-data";
import {
  invokeZerodhaEdge,
  parseZerodhaOptionChainSnapshot,
  verifiedDevelopmentAccessToken,
  type ZerodhaConnectionStatus
} from "@/modules/brokers/zerodha-edge-server";
import {
  readZerodhaUserScopedOptionsWorkspace
} from "@/modules/brokers/zerodha-options-workspace";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import {
  readExpiry,
  readOptionSide,
  readUnderlying
} from "@/modules/options/instrument-context";
import type {
  OptionsWorkspaceReadModel
} from "@/modules/options/option-chain-read-model";
import {
  createDisconnectedOptionsSnapshot
} from "@/modules/options/workspace-selection";
import { OptionsWorkspace } from "../../options/options-workspace";
import styles from "./options-preview.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Development Zerodha Options Preview",
  description:
    "Development-only user-scoped Zerodha Option Chain preview through NIVEDGE's provider-neutral Options model.",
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

function chainErrorMessage(error: string | undefined): string {
  if (error === "invalid_option_chain_request") {
    return "Choose NIFTY, BANKNIFTY or FINNIFTY and use a valid expiry.";
  }
  if (error === "option_chain_contracts_unavailable") {
    return "No paired CE/PE contracts were available for that underlying and expiry in the current Kite instrument master.";
  }
  if (error === "fresh_aal2_required") {
    return "Refresh authenticator verification before requesting the broker Option Chain snapshot.";
  }
  if (error === "reauthorization_required") {
    return "The Zerodha session is no longer valid. Reconnect the broker account.";
  }
  if (error === "rate_limited") {
    return "Zerodha rate-limited the snapshot request. This preview does not poll automatically.";
  }
  return "The user-scoped Zerodha Option Chain snapshot could not be refreshed.";
}

export default async function DevelopmentOptionsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { client, userId } = await getApprovedDevelopmentAccount();
  const params = await searchParams;
  const underlying = readUnderlying(params.symbol) ?? "NIFTY";
  const requestedExpiry = readExpiry(params.expiry);
  const strikeValue =
    typeof params.strike === "string" &&
    /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike)
      ? Number(params.strike)
      : 0;
  const requestedStrike =
    requestedExpiry && strikeValue > 0 ? strikeValue : undefined;
  const requestedOptionSide = requestedStrike
    ? readOptionSide(params.option)
    : undefined;

  const verified = await verifiedDevelopmentAccessToken(client, userId);
  let connection: ZerodhaConnectionStatus | null = null;
  let model = disconnectedModel(underlying, false);
  let message =
    "Connect Zerodha and verify this browser recently before loading a private broker snapshot.";
  let error: string | null = null;
  let ageMs: number | null = null;

  if (verified) {
    const statusResult = await invokeZerodhaEdge(
      "status",
      verified.accessToken
    );
    const statusBody = statusResult.body as
      | ZerodhaConnectionStatus
      | { error?: string }
      | null;
    if (
      statusResult.ok &&
      statusBody &&
      "connected" in statusBody
    ) {
      connection = statusBody;
      model = disconnectedModel(underlying, statusBody.connected);
    } else {
      error = "The Zerodha connection status could not be verified.";
    }
  } else {
    error = "The current development session could not provide a verified broker access token.";
  }

  if (connection?.connected) {
    if (!verified?.freshTotp) {
      error =
        "Refresh authenticator verification before loading the user-scoped Option Chain preview.";
    } else if (
      typeof connection.account !== "string" ||
      connection.account.length < 1
    ) {
      error =
        "The connected Zerodha account identity is unavailable, so the snapshot was rejected.";
    } else {
      const chainResult = await invokeZerodhaEdge(
        "option-chain",
        verified.accessToken,
        {
          underlying,
          ...(requestedExpiry ? { expiry: requestedExpiry } : {})
        }
      );

      if (!chainResult.ok) {
        const body = chainResult.body as { error?: string } | null;
        error = chainErrorMessage(body?.error);
      } else {
        const snapshot = parseZerodhaOptionChainSnapshot(
          chainResult.body
        );
        if (!snapshot) {
          error =
            "The broker Option Chain response failed NIVEDGE validation.";
        } else {
          try {
            const read =
              await readZerodhaUserScopedOptionsWorkspace(
                snapshot,
                {
                  underlying,
                  expiry: requestedExpiry ?? null
                },
                new Date().toISOString(),
                connection.account
              );

            if (read.status === "fresh") {
              model = read.model;
              ageMs = read.ageMs;
              message =
                "Fresh user-scoped Zerodha snapshot is projected through the provider-neutral Options read model.";
            } else if (read.status === "stale") {
              error =
                "The broker Option Chain snapshot is stale under the 30-second development preview freshness policy.";
            } else if (read.status === "future") {
              error =
                "The broker Option Chain snapshot timestamp is too far in the future and was rejected.";
            } else {
              error =
                "The broker Option Chain snapshot is unavailable.";
            }
          } catch {
            error =
              "The broker snapshot did not match the requested underlying, expiry or connected account and was rejected.";
          }
        }
      }
    }
  }

  return (
    <main id="main-content" className={styles.page}>
      <section
        className={styles.boundary}
        aria-labelledby="zerodha-options-preview-title"
      >
        <div className={styles.boundaryHead}>
          <div>
            <p className={styles.eyebrow}>Development-only broker preview</p>
            <h1 id="zerodha-options-preview-title">
              User-scoped Zerodha Options workspace
            </h1>
          </div>
          <div className={styles.badges} aria-label="Preview boundaries">
            <span>Private broker data</span>
            <span>Partial / bounded coverage</span>
            <span>No persistence</span>
            <span>Live orders disabled</span>
          </div>
        </div>
        <p>
          This route reuses the real NIVEDGE Options workspace with one
          authenticated Zerodha snapshot. It is not a platform-wide licensed
          market-data feed, does not claim complete strike coverage, and does
          not unlock PCR or Max Pain from the bounded window.
        </p>
        <div className={styles.links}>
          <Link href="/development/brokers">Broker controls</Link>
          <Link href="/options">Public fail-closed Options workspace</Link>
          {!verified?.freshTotp ? (
            <Link href="/development/security?reauth=broker">
              Refresh authenticator
            </Link>
          ) : null}
        </div>
      </section>

      {error ? (
        <p className={styles.error} role="alert">{error}</p>
      ) : (
        <p className={styles.notice} role="status">
          {message}
          {ageMs === null ? "" : ` Snapshot age: ${ageMs.toLocaleString("en-IN")} ms.`}
        </p>
      )}

      <OptionsWorkspace
        model={model}
        underlying={underlying}
        requestedExpiry={requestedExpiry}
        requestedStrike={requestedStrike}
        requestedOptionSide={requestedOptionSide}
        optionsPath="/development/options"
        traderPath="/development/trader"
        brokerPath="/development/brokers"
      />
    </main>
  );
}
