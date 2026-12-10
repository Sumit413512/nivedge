-- NIVEDGE production hardening: cover the broker credential composite foreign key.
-- Schema-only. No runtime grants, provider access, Auth activation, or data mutation.
begin;
create index if not exists broker_read_credentials_connection_owner_provider_idx
  on private.broker_read_credentials(connection_id, owner_id, provider_code);
commit;
