# Nivedge Email / Transactional Event Model — v0.1

Gmail remains human/business operations only. No transactional provider has been selected.

## Security-critical candidate events
- new login/security alert where appropriate;
- password/email change;
- MFA enrollment/recovery changes;
- broker connected/disconnected/reauthorization required;
- suspicious/high-risk account action;
- live-order submission/failure only where messaging latency/semantics are appropriate and broker remains source of truth.

## Product candidate events
- followed expert publishes/updates eligible research;
- opportunity withdrawn/expired;
- paper-follow status summary;
- compliance/terms re-consent required.

## Expert/compliance events
- registration nearing expiry;
- publication permission changed;
- compliance review requires action;
- complaint/incident assignment.

## Rules
- email is not the authoritative real-time order-status channel;
- do not put broker tokens, full account identifiers or unnecessary sensitive trade data in email;
- every template has a version and event schema;
- production sender domain needs SPF, DKIM and DMARC;
- separate operational/transactional consent from marketing consent;
- unsubscribe/preferences apply where legally required without disabling mandatory security communications improperly;
- preview/dev environments must not email real users by accident.

## Provider-selection criteria
- reliable API/webhooks;
- domain-authentication support;
- bounce/complaint handling;
- suppression lists;
- regional/privacy terms;
- audit/event IDs;
- sandbox/test mode;
- predictable pricing.
