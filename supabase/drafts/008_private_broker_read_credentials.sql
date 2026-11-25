-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Ciphertext only; no runtime grants or real provider credentials. Rollback by default.
begin;
create table private.broker_read_connections (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 provider_code text not null check(provider_code in ('zerodha_kite','upstox','dhanhq_partner')),
 provider_account_id text not null check(provider_account_id ~ '^[A-Za-z0-9_-]{1,80}$'),
 revision bigint not null default 1 check(revision between 1 and 9007199254740991),
 enabled boolean not null default false,
 revoked_at timestamptz,
 unique(id,owner_id,provider_code),
 check(not enabled or revoked_at is null)
);
create table private.broker_read_credentials (
 connection_id uuid primary key,
 owner_id uuid not null,
 provider_code text not null,
 key_version text not null check(key_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
 nonce_hex text not null check(nonce_hex ~ '^[a-f0-9]{24}$'),
 ciphertext_hex text not null check(ciphertext_hex ~ '^[a-f0-9]+),
 expires_at_ms bigint not null check(expires_at_ms between 1 and 9007199254740991),
 foreign key(connection_id,owner_id,provider_code) references private.broker_read_connections(id,owner_id,provider_code) on delete cascade
);
alter table private.broker_read_connections enable row level security;
alter table private.broker_read_credentials enable row level security;
revoke all on table private.broker_read_connections,private.broker_read_credentials from public,anon,authenticated,service_role;
create index broker_read_connections_owner_idx on private.broker_read_connections(owner_id);

-- Only a future dedicated trusted server can invoke these after fresh session,
-- provider identity, rights and key-management checks. No browser or admin UI.
create function private.replace_broker_read_credential(p_owner uuid,p_connection uuid,p_provider text,p_expected bigint,p_key text,p_nonce text,p_cipher text,p_expiry bigint)
returns text language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections;
begin
 select * into conn from private.broker_read_connections c where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider for update;
 if not found then return 'denied'::text; end if;
 if conn.enabled is not true or conn.revoked_at is not null then return 'denied'::text; end if;
 perform 1 from auth.users u where u.id=p_owner and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of u;
 if not found then return 'denied';end if;
 if conn.revision is distinct from p_expected then return 'conflict';end if;
 if p_expiry<=floor(extract(epoch from clock_timestamp())*1000) then return 'denied';end if;
 insert into private.broker_read_credentials(connection_id,owner_id,provider_code,key_version,nonce_hex,ciphertext_hex,expires_at_ms)
 values(p_connection,p_owner,p_provider,p_key,p_nonce,p_cipher,p_expiry)
 on conflict(connection_id) do update set key_version=excluded.key_version,nonce_hex=excluded.nonce_hex,ciphertext_hex=excluded.ciphertext_hex,expires_at_ms=excluded.expires_at_ms;
 update private.broker_read_connections set revision=revision+1 where id=p_connection;
 return 'stored';
end;
$$;
create function private.read_broker_read_credential(p_owner uuid,p_connection uuid,p_provider text)
returns table("keyVersion" text,"nonceHex" text,"ciphertextHex" text,"expiresAtMs" text,revision text)
language sql security invoker set search_path='' as $$
 select k.key_version,k.nonce_hex,k.ciphertext_hex,k.expires_at_ms::text,c.revision::text
 from private.broker_read_connections c join private.broker_read_credentials k on k.connection_id=c.id
 join auth.users u on u.id=c.owner_id
 where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider and c.enabled and c.revoked_at is null
 and k.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)
 and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp());
$$;
-- Local disable and erase only. Provider revocation is a separate required
-- action with its own receipt; do not represent local disable as provider revoke.
create function private.disable_broker_read_connection(p_owner uuid,p_connection uuid,p_provider text)
returns text language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections;
begin
 select * into conn from private.broker_read_connections c where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider for update;
 if not found then return 'denied';end if;
 delete from private.broker_read_credentials where connection_id=p_connection;
 if conn.revoked_at is not null then return 'already_disabled';end if;
 update private.broker_read_connections set enabled=false,revoked_at=clock_timestamp(),revision=revision+1 where id=p_connection;
 return 'disabled';
end;
$$;
revoke all on function private.replace_broker_read_credential(uuid,uuid,text,bigint,text,text,text,bigint),private.read_broker_read_credential(uuid,uuid,text),private.disable_broker_read_connection(uuid,uuid,text) from public,anon,authenticated,service_role;
rollback;
 and length(ciphertext_hex) between 34 and 16416 and length(ciphertext_hex)%2=0),
 expires_at_ms bigint not null check(expires_at_ms between 1 and 9007199254740991),
 foreign key(connection_id,owner_id,provider_code) references private.broker_read_connections(id,owner_id,provider_code) on delete cascade
);
alter table private.broker_read_connections enable row level security;
alter table private.broker_read_credentials enable row level security;
revoke all on table private.broker_read_connections,private.broker_read_credentials from public,anon,authenticated,service_role;
create index broker_read_connections_owner_idx on private.broker_read_connections(owner_id);

-- Only a future dedicated trusted server can invoke these after fresh session,
-- provider identity, rights and key-management checks. No browser or admin UI.
create function private.replace_broker_read_credential(p_owner uuid,p_connection uuid,p_provider text,p_expected bigint,p_key text,p_nonce text,p_cipher text,p_expiry bigint)
returns text language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections;
begin
 select * into conn from private.broker_read_connections c where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider for update;
 if not found or not conn.enabled or conn.revoked_at is not null then return 'denied';end if;
 perform 1 from auth.users u where u.id=p_owner and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of u;
 if not found then return 'denied';end if;
 if conn.revision is distinct from p_expected then return 'conflict';end if;
 if p_expiry<=floor(extract(epoch from clock_timestamp())*1000) then return 'denied';end if;
 insert into private.broker_read_credentials(connection_id,owner_id,provider_code,key_version,nonce_hex,ciphertext_hex,expires_at_ms)
 values(p_connection,p_owner,p_provider,p_key,p_nonce,p_cipher,p_expiry)
 on conflict(connection_id) do update set key_version=excluded.key_version,nonce_hex=excluded.nonce_hex,ciphertext_hex=excluded.ciphertext_hex,expires_at_ms=excluded.expires_at_ms;
 update private.broker_read_connections set revision=revision+1 where id=p_connection;
 return 'stored';
end;
$$;
create function private.read_broker_read_credential(p_owner uuid,p_connection uuid,p_provider text)
returns table("keyVersion" text,"nonceHex" text,"ciphertextHex" text,"expiresAtMs" text,revision text)
language sql security invoker set search_path='' as $$
 select k.key_version,k.nonce_hex,k.ciphertext_hex,k.expires_at_ms::text,c.revision::text
 from private.broker_read_connections c join private.broker_read_credentials k on k.connection_id=c.id
 join auth.users u on u.id=c.owner_id
 where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider and c.enabled and c.revoked_at is null
 and k.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)
 and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp());
$$;
-- Local disable and erase only. Provider revocation is a separate required
-- action with its own receipt; do not represent local disable as provider revoke.
create function private.disable_broker_read_connection(p_owner uuid,p_connection uuid,p_provider text)
returns text language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections;
begin
 select * into conn from private.broker_read_connections c where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider for update;
 if not found then return 'denied';end if;
 delete from private.broker_read_credentials where connection_id=p_connection;
 if conn.revoked_at is not null then return 'already_disabled';end if;
 update private.broker_read_connections set enabled=false,revoked_at=clock_timestamp(),revision=revision+1 where id=p_connection;
 return 'disabled';
end;
$$;
revoke all on function private.replace_broker_read_credential(uuid,uuid,text,bigint,text,text,text,bigint),private.read_broker_read_credential(uuid,uuid,text),private.disable_broker_read_connection(uuid,uuid,text) from public,anon,authenticated,service_role;
rollback;
