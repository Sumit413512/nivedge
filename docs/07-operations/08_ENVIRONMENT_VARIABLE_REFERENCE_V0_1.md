# Environment Variable Reference v0.1

Values are intentionally never stored in this document.

| Variable | Exposure | Purpose | Current |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser-safe | Assigned Supabase project API URL | baseline required when Supabase client used |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe publishable credential | Supabase client initialization with RLS | baseline required when Supabase client used |
| `NEXT_PUBLIC_APP_ENV` | Browser-safe metadata | environment label | baseline |
| `NEXT_PUBLIC_SITE_URL` | Browser-safe | canonical/current site origin for app behavior; HTTPS required outside localhost/loopback development | baseline |
| `NIVEDGE_MAINTENANCE_MODE` | Server-only operational flag | fail-closed private mutation gate during incident/recovery maintenance; unset/blank/`false` disables, any other configured value blocks unsafe methods | implemented development-foundation control |

## Future server-only categories — names defined only when implementation exists
- broker application/client secrets;
- broker token-encryption/signing material;
- transactional email API credential;
- observability/error-monitoring server credential;
- webhook signature secrets;
- scheduled-job/internal service secrets.

No generic `SUPABASE_SECRET_KEY` is requested until a specific reviewed privileged server workflow requires it.

## Rules
- `NEXT_PUBLIC_` is prohibited for privileged secrets.
- GitHub repository files contain names/examples only, never live values.
- Deployment environment scope is explicit: Cloudflare development/preview is verified; production values remain separately approved and must not be inferred from development configuration.
- Rotation procedure and owning integration are documented before adding a secret.
- Logs/errors must redact environment values.

## Public URL validation
- `NEXT_PUBLIC_SITE_URL` must be an origin only; credentials, paths, query strings and fragments are rejected.
- HTTPS is mandatory outside localhost/loopback development.
- `NEXT_PUBLIC_SUPABASE_URL` must be a clean HTTPS origin and is separately checked against blocked cross-project Supabase refs.


## Maintenance write gate
- `NIVEDGE_MAINTENANCE_MODE` is not browser-visible and must never be prefixed with `NEXT_PUBLIC_`.
- Operators should use only `true` or `false`.
- The parser is intentionally fail-closed: a non-empty value other than exact `false` keeps unsafe private-route methods blocked.
- This flag is an incident containment control, not a substitute for deployment rollback, database backup/restore or provider kill controls.
