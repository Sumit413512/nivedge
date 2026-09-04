# Nivedge Email Infrastructure Plan

## Current state
Gmail connector is authenticated for human/business correspondence. No Nivedge transactional sender identity or application email provider is configured.

## Policy
- Do not treat a personal Gmail inbox as the application's transactional email backend by default.
- Do not send project email unless a concrete recipient/message action is authorized.
- Product-triggered emails require defined events, templates, consent/legal basis, sender domain, SPF/DKIM/DMARC, bounce/complaint handling and environment separation.

## Gate-dependent work
After product/auth requirements exist, define verification/reset/security alerts, operational notifications, marketing-consent boundaries and provider selection. Preserve Gmail for human support/ops unless a different decision is made.