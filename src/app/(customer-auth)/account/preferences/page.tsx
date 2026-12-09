import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import {
  customerSegments,
  customerThemePreferences,
  customerTimeZones,
  customerTradingStyles,
  hasCustomerPreferencesMetadata,
  readCustomerPreferences,
  riskPercentLabel
} from "@/modules/identity/customer-preferences";
import {
  resetCustomerPreferences,
  saveCustomerPreferences
} from "./actions";
import styles from "./preferences.module.css";

export const metadata = { title: "Account preferences" };

const segmentLabels = {
  indian_indices: "Indian indices",
  equities: "Cash equities",
  options: "Options",
  crypto_spot: "Crypto spot",
  crypto_perpetual: "Crypto perpetual",
  forex: "Forex"
} as const;

const styleLabels = {
  intraday: "Intraday",
  swing: "Swing",
  positional: "Positional",
  mixed: "Mixed"
} as const;

const themeLabels = {
  system: "System",
  light: "Light",
  dark: "Dark"
} as const;

export default async function AccountPreferencesPage({
  searchParams
}: {
  searchParams: Promise<{
    saved?: string;
    reset?: string;
    error?: string;
  }>;
}) {
  const config = await getCustomerAuthConfig();
  if (!config || !areExtendedCustomerAccountFeaturesEnabled(config)) notFound();

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user.email, config)) {
    redirect("/sign-in");
  }

  const preferences = readCustomerPreferences(data.user.user_metadata);
  const hasSavedPreferences = hasCustomerPreferencesMetadata(
    data.user.user_metadata
  );
  const params = await searchParams;

  return (
    <main
      id="main-content"
      className={styles.page}
      data-theme={preferences.theme}
    >
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Account · Preferences</p>
          <h1>Set defaults without giving them execution authority.</h1>
          <p>
            These settings personalize research and paper-planning defaults.
            They never authorize a broker, size a live order, bypass MFA, or
            enable execution.
          </p>
        </div>
        <div className={styles.stateCard}>
          <span>Preference state</span>
          <strong>{hasSavedPreferences ? "Saved" : "Using defaults"}</strong>
          <small>Version 1 · account scoped</small>
        </div>
      </header>

      <nav className={styles.accountNav} aria-label="Account settings">
        <Link href="/account">Account overview</Link>
        <Link href="/account/preferences" aria-current="page">Preferences</Link>
        <Link href="/account/security">Security</Link>
        <Link href="/brokers">Broker connections</Link>
      </nav>

      {params.saved === "1" ? (
        <p className={styles.notice} role="status">
          Preferences saved to your signed-in account.
        </p>
      ) : null}
      {params.reset === "1" ? (
        <p className={styles.notice} role="status">
          Preferences reset to NIVEDGE defaults.
        </p>
      ) : null}
      {params.error ? (
        <p className={styles.error} role="alert">
          {params.error === "invalid"
            ? "One or more preference values were invalid. Review the form and try again."
            : "Preferences could not be saved. Your previous settings remain unchanged."}
        </p>
      ) : null}

      <section className={styles.boundary} aria-label="Preference security boundary">
        <strong>USER-CONTROLLED METADATA · NOT AUTHORIZATION</strong>
        <p>
          Preference metadata is editable by the signed-in user and is therefore
          never trusted for account permissions, broker access, MFA, execution
          rights, compliance state, or security decisions.
        </p>
      </section>

      <form action={saveCustomerPreferences} className={styles.form}>
        <section className={styles.section} aria-labelledby="trading-defaults-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Trading defaults</p>
              <h2 id="trading-defaults-title">How you usually plan.</h2>
            </div>
            <p>
              Defaults reduce repetitive typing in future planning workflows;
              they do not create or submit an order.
            </p>
          </div>

          <div className={styles.fieldGrid}>
            <label>
              <span>Trading style</span>
              <select name="tradingStyle" defaultValue={preferences.tradingStyle}>
                {customerTradingStyles.map((style) => (
                  <option value={style} key={style}>{styleLabels[style]}</option>
                ))}
              </select>
            </label>

            <label>
              <span>Default quantity</span>
              <input
                name="defaultQuantity"
                type="number"
                inputMode="numeric"
                min="1"
                max="1000000"
                step="1"
                defaultValue={preferences.defaultQuantity}
              />
              <small>Planning default only · 1 to 1,000,000 units/contracts.</small>
            </label>

            <label>
              <span>Risk per paper trade (%)</span>
              <input
                name="riskPerTradePercent"
                type="number"
                inputMode="decimal"
                min="0.1"
                max="5"
                step="0.01"
                defaultValue={riskPercentLabel(preferences)}
              />
              <small>Planning preference only · 0.10% to 5.00%.</small>
            </label>

            <label>
              <span>Default alert direction</span>
              <select
                name="defaultAlertDirection"
                defaultValue={preferences.defaultAlertDirection}
              >
                <option value="above">At or above</option>
                <option value="below">At or below</option>
              </select>
            </label>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="segments-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Market focus</p>
              <h2 id="segments-title">Preferred segments.</h2>
            </div>
            <p>Select at least one. This controls future personalization, not data entitlement.</p>
          </div>

          <fieldset className={styles.checkGrid}>
            <legend>Segments</legend>
            {customerSegments.map((segment) => (
              <label key={segment}>
                <input
                  type="checkbox"
                  name="preferredSegment"
                  value={segment}
                  defaultChecked={preferences.preferredSegments.includes(segment)}
                />
                <span>{segmentLabels[segment]}</span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className={styles.section} aria-labelledby="display-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Display &amp; time</p>
              <h2 id="display-title">How NIVEDGE should present context.</h2>
            </div>
          </div>

          <div className={styles.fieldGrid}>
            <label>
              <span>Timezone</span>
              <select name="timeZone" defaultValue={preferences.timeZone}>
                {customerTimeZones.map((zone) => (
                  <option value={zone} key={zone}>{zone}</option>
                ))}
              </select>
              <small>
                Used for protected Account timestamp presentation. Market-data
                and source timestamps keep their own authoritative time context.
              </small>
            </label>

            <label>
              <span>Theme preference</span>
              <select name="theme" defaultValue={preferences.theme}>
                {customerThemePreferences.map((theme) => (
                  <option value={theme} key={theme}>{themeLabels[theme]}</option>
                ))}
              </select>
              <small>
                Applied to protected Account, Preferences and Security surfaces.
                The public product shell keeps its existing theme behavior.
              </small>
            </label>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="notifications-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Notification intent</p>
              <h2 id="notifications-title">Remember intent, not delivery.</h2>
            </div>
            <p>
              NIVEDGE does not activate email, push, SMS, or background market
              monitoring from these controls.
            </p>
          </div>

          <div className={styles.toggleList}>
            <label>
              <input
                type="checkbox"
                name="priceAlertNotificationIntent"
                defaultChecked={preferences.priceAlertNotificationIntent}
              />
              <span>
                <strong>Price-alert notification intent</strong>
                <small>
                  Remember that I want notifications when a reviewed delivery
                  channel is added. Current Watchlist alerts remain foreground-only.
                </small>
              </span>
            </label>

            <label>
              <input
                type="checkbox"
                name="productUpdateIntent"
                defaultChecked={preferences.productUpdateIntent}
              />
              <span>
                <strong>Product-update intent</strong>
                <small>
                  Remember my preference. This toggle does not send or subscribe
                  me to a message by itself.
                </small>
              </span>
            </label>
          </div>
        </section>

        <div className={styles.actions}>
          <button type="submit">Save preferences</button>
          <Link href="/account">Cancel</Link>
        </div>
      </form>

      <section className={styles.useDefaults} aria-labelledby="use-defaults-title">
        <div>
          <p className={styles.eyebrow}>Use these defaults</p>
          <h2 id="use-defaults-title">Prefill a planning workflow.</h2>
          <p>
            These links carry only validated, editable planning hints. They do
            not create an alert, paper draft, position, or broker order.
          </p>
        </div>
        <div className={styles.launchGrid}>
          <Link
            href={`/trader?symbol=NIFTY&quantity=${preferences.defaultQuantity}#paper-trade`}
          >
            <strong>Paper planner</strong>
            <span>Open NIFTY with quantity {preferences.defaultQuantity} prefilled.</span>
          </Link>
          <Link
            href={`/watchlist?direction=${preferences.defaultAlertDirection}`}
          >
            <strong>Watchlist alert</strong>
            <span>
              Start the alert condition at {preferences.defaultAlertDirection === "below" ? "At or below" : "At or above"}.
            </span>
          </Link>
        </div>
        <p className={styles.riskBoundary}>
          Risk preference ({riskPercentLabel(preferences)}%) is not auto-applied:
          capital sizing needs account value and stop-distance context before a
          safe risk amount can be calculated.
        </p>
      </section>

      <section className={styles.resetSection} aria-labelledby="reset-title">
        <div>
          <p className={styles.eyebrow}>Reset</p>
          <h2 id="reset-title">Return to NIVEDGE defaults.</h2>
          <p>
            Reset clears the saved preference object while preserving unrelated
            account metadata and security state.
          </p>
        </div>
        <form action={resetCustomerPreferences}>
          <button type="submit">Reset preferences</button>
        </form>
      </section>
    </main>
  );
}
