# Reviewed development migrations

M001 and six inert rehearsal-history baseline markers are approved in source for the dedicated NIVEDGE Development project only. See the [promotion package](../../docs/09-testing/14_M001_DEVELOPMENT_PROMOTION_2026-10-20.md).

The exact allowlist/checksum guard replaces the former zero-executable-migration rule. Unknown migrations, altered M001 SQL/types and executable history markers fail verification. Production application remains gated.
