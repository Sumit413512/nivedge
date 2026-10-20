import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesInsert, TablesUpdate } from "../../src/lib/supabase/database.types";

// Compile-only contract. Generated schema types do not encode SQL grants or RLS.
type ProfileInsert = Pick<TablesInsert<"profiles">, "id" | "display_name">;
type ProfileUpdate = Pick<TablesUpdate<"profiles">, "display_name">;
type ConsentInsert = Pick<TablesInsert<"user_consents">, "user_id" | "terms_version_id" | "accepted_via">;

export function checkM001Compatibility(client: SupabaseClient<Database>, userId: string, termsId: string) {
  const profile: ProfileInsert = { id: userId, display_name: "Development test" };
  const update: ProfileUpdate = { display_name: null };
  const consent: ConsentInsert = { user_id: userId, terms_version_id: termsId, accepted_via: "web" };
  void client.from("profiles").insert(profile);
  void client.from("profiles").update(update).eq("id", userId);
  void client.from("user_consents").insert(consent);
  void client.from("terms_versions").select("id,document_type,version,status,effective_at");
  void client.from("organization_memberships").select("organization_id,user_id,role");
  void client.from("expert_profiles").select("id,organization_id,publication_status");
  void client.from("regulatory_registrations").select("id,expert_profile_id,status");
  void client.from("organizations").select("id,created_by,slug");
  // @ts-expect-error Broker orders belong to a later tranche.
  void client.from("broker_orders");
  // @ts-expect-error Ownership IDs must be strings.
  void client.from("profiles").insert({ id: 42 });
  // @ts-expect-error Normal profile updates cannot set server-owned timestamps.
  const forbiddenProfile: ProfileUpdate = { updated_at: "2026-10-20T00:00:00Z" };
  // @ts-expect-error Normal consent inserts cannot override accepted_at.
  const forbiddenConsent: ConsentInsert = { user_id: userId, terms_version_id: termsId, accepted_at: "2026-10-20T00:00:00Z" };
  void forbiddenProfile;
  void forbiddenConsent;
}
