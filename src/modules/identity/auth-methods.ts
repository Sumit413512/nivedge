export const primaryAuthMethodKinds = [
  "password",
  "email_otp",
  "magic_link",
  "phone_otp",
  "oauth",
  "sso_saml"
] as const;

export type PrimaryAuthMethodKind = (typeof primaryAuthMethodKinds)[number];

export interface PrimaryAuthMethodDescriptor {
  kind: PrimaryAuthMethodKind;
  label: string;
  providerCode?: string;
}

/**
 * Gate-4 provider-neutral source contract. This array intentionally stays empty
 * until the enabled Supabase Auth providers and product UX decision are verified.
 */
export const configuredPrimaryAuthMethods: readonly PrimaryAuthMethodDescriptor[] = [];
