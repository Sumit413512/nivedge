# Environment Variable Reference v0.1

Values are intentionally never stored in this document.

| Variable | Exposure | Purpose | Current |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser-safe | Assigned Supabase project API URL | baseline required when Supabase client used |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe publishable credential | Supabase client initialization with RLS | baseline required when Supabase client used |
| `NEXT_PUBLIC_APP_ENV` | Browser-safe metadata | environment label | baseline |
| `NEXT_PUBLIC_SITE_URL` | Browser-safe | canonical/current site origin for app behavior; HTTPS required outside localhost/loopback development | baseline |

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
- Vercel environment scope is explicit: preview vs production.
- Rotation procedure and owning integration are documented before adding a secret.
- Logs/errors must redact environment values.

## Public URL validation
- `NEXT_PUBLIC_SITE_URL` must be an origin only; credentials, paths, query strings and fragments are rejected.
- HTTPS is mandatory outside localhost/loopback development.
- `NEXT_PUBLIC_SUPABASE_URL` must be a clean HTTPS origin and is separately checked against blocked cross-project Supabase refs.
