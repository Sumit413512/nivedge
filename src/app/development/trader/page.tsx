import type { Metadata } from "next";
import Link from "next/link";
import {
  invokeZerodhaEdge,
  parseZerodhaOptionChainSnapshot,
  verifiedDevelopmentAccessToken,
  type ZerodhaConnectionStatus
} from "@/modules/brokers/zerodha-edge-server";
import {
  readZerodhaUserScopedOptionsWorkspace,
  selectZerodhaUserScopedOptionDerivativePlan,
  selectZerodhaUserScopedOptionPlanReference,
  type ZerodhaUserScopedOptionDerivativePlan
} from "@/modules/brokers/zerodha-options-workspace";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import {
  readExpiry,
  readOptionSide,
  readUnderlying
} from "@/modules/options/instrument-context";
import type { OptionPaperPlanReference } from "@/modules/options/option-paper-plan-reference";
import { readTraderWorkspaceOpportunities } from "@/modules/trader/workspace-read-model";
import { TraderWorkspace } from "../../trader/trader-workspace";
import styles from "./trader-preview.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Development Zerodha Trader Preview",
  description:
    "Development-only paper-planning handoff from a fresh user-scoped Zerodha Option Chain snapshot.",
  robots: { index: false, follow: false }
};

function chainErrorMessage(error: string | undefined): string {
  if (error === "invalid_option_chain_request") {
    return "The selected option contract is not a valid Zerodha Option Chain request.";
  }
  if (error === "option_chain_contracts_unavailable") {
    return "The current Kite instrument master did not return paired CE/PE contracts for this expiry.";
  }
  if (error === "fresh_aal2_required") {
    return "Refresh authenticator verification before loading a broker price reference.";
  }
  if (error === "reauthorization_required") {
    return "The Zerodha session is no longer valid. Reconnect the broker account.";
  }
  if (error === "rate_limited") {
    return "Zerodha rate-limited this snapshot request. No automatic polling is used here.";
  }
  return "The user-scoped Zerodha Option Chain snapshot could not be refreshed.";
}

export default async function DevelopmentTraderPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { client, userId } = await getApprovedDevelopmentAccount();
  const params = await searchParams;
  const symbol = readUnderlying(params.symbol) ?? "NIFTY";
  const expiry = readExpiry(params.expiry);
  const strikeValue =
    typeof params.strike === "string" &&
    /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike)
      ? Number(params.strike)
      : 0;
  const strike = expiry && strikeValue > 0 ? strikeValue : undefined;
  const optionSide = strike ? readOptionSide(params.option) : undefined;

  const opportunities = await readTraderWorkspaceOpportunities();
  const matchingOpportunities = opportunities.filter(
    item => item.symbol.toUpperCase() === symbol
  );

  const verified = await verifiedDevelopmentAccessToken(client, userId);
  let connection: ZerodhaConnectionStatus | null = null;
  let reference: OptionPaperPlanReference | undefined;
  let derivativePlan: ZerodhaUserScopedOptionDerivativePlan | undefined;
  let message =
    "Choose a specific call or put from the development Option Chain to attach a fresh broker reference.";
  let error: string | null = null;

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
    } else {
      error = "The Zerodha connection status could not be verified.";
    }
  } else {
    error =
      "The current development session could not provide a verified broker access token.";
  }

  const hasExactOptionContract =
    expiry !== undefined &&
    strike !== undefined &&
    optionSide !== undefined;

  if (connection?.connected && hasExactOptionContract) {
    if (!verified?.freshTotp) {
      error =
        "Refresh authenticator verification before loading the selected broker reference.";
    } else if (
      typeof connection.account !== "string" ||
      connection.account.length < 1
    ) {
      error =
        "The connected Zerodha account identity is unavailable, so the reference was rejected.";
    } else {
      const chainResult = await invokeZerodhaEdge(
        "option-chain",
        verified.accessToken,
        {
          underlying: symbol,
          expiry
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
                  underlying: symbol,
                  expiry
                },
                new Date().toISOString(),
                connection.account
              );

            if (read.status === "fresh") {
              const selected =
                selectZerodhaUserScopedOptionPlanReference(
                  read,
                  strike,
                  optionSide
                );

              if (selected) {
                reference = selected;
                const verifiedDerivative =
                  selectZerodhaUserScopedOptionDerivativePlan(
                    snapshot,
                    read,
                    strike,
                    optionSide
                  );
                if (verifiedDerivative) {
                  derivativePlan = verifiedDerivative;
                  message =
                    "Fresh Zerodha LTP plus exact Kite lot size and tick size are attached to the verified derivative paper planner.";
                } else {
                  message =
                    "A fresh Zerodha LTP is attached as an editable paper-plan reference. Exact contract metadata is not available in this snapshot, so NIVEDGE is using the manual paper planner.";
                }
              } else {
                error =
                  "The fresh bounded Option Chain did not contain an LTP for the selected strike and side. Enter a hypothetical paper entry manually.";
              }
            } else if (read.status === "stale") {
              error =
                "The broker snapshot is older than the 30-second development reference window. No price was carried into the planner.";
            } else if (read.status === "future") {
              error =
                "The broker snapshot timestamp is too far in the future and was rejected.";
            } else {
              error =
                "The broker Option Chain snapshot is unavailable.";
            }
          } catch {
            error =
              "The broker snapshot did not match the selected contract or connected account and was rejected.";
          }
        }
      }
    }
  } else if (connection?.connected && !hasExactOptionContract) {
    message =
      "Zerodha is connected. Select an expiry, strike and call/put side in the development Option Chain to attach a fresh reference.";
  } else if (connection && !connection.connected) {
    error =
      "Zerodha is not connected. The paper planner remains available without a broker reference.";
  }

  return (
    <main id="main-content" className={styles.page}>
      <section
        className={styles.boundary}
        aria-labelledby="zerodha-trader-preview-title"
      >
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>
              Development-only broker handoff
            </p>
            <h1 id="zerodha-trader-preview-title">
              Zerodha option reference → verified paper plan
            </h1>
          </div>
          <div className={styles.badges} aria-label="Handoff boundaries">
            <span>Fresh snapshot only</span>
            <span>Editable reference</span>
            <span>Session draft only</span>
            <span>No fill / no order</span>
          </div>
        </div>
        <p>
          This route re-reads the selected contract from the authenticated
          user-scoped Zerodha Option Chain. When the same snapshot also carries
          validated Kite instrument-master metadata, NIVEDGE uses the exact lot
          size and tick size in the derivative paper planner and only uses the
          fresh LTP as an editable starting reference. It is not an executable
          quote, broker fill, margin promise, position or order instruction.
        </p>
        <div className={styles.links}>
          <Link href={
            expiry
              ? `/development/options?symbol=${encodeURIComponent(symbol)}&expiry=${encodeURIComponent(expiry)}`
              : `/development/options?symbol=${encodeURIComponent(symbol)}`
          }>
            Back to development Option Chain
          </Link>
          <Link href="/development/brokers">Broker controls</Link>
          <Link href="/trader">Public Trader workspace</Link>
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
        <p className={styles.notice} role="status">{message}</p>
      )}

      <TraderWorkspace
        key={[
          symbol,
          expiry ?? "",
          strike ?? "",
          optionSide ?? "",
          reference?.observedAt ?? "",
          derivativePlan?.contract.instrumentToken ?? ""
        ].join(":")}
        opportunities={matchingOpportunities}
        symbol={symbol}
        expiry={expiry}
        strike={strike}
        optionSide={optionSide}
        optionsPath="/development/options"
        traderPath="/development/trader"
        manualPlanReference={reference}
        brokerDerivativePlan={
          derivativePlan
            ? {
                contract: derivativePlan.contract,
                metadataRetrievedAt: derivativePlan.metadataRetrievedAt,
                referencePrice: derivativePlan.reference.price
              }
            : undefined
        }
      />
    </main>
  );
}
