## Requirement / issue
Link the traced requirement, ADR, or issue. Do not merge speculative product behavior while Gate 0 is blocked.

## Change summary
What changed and why?

## Risk review
- [ ] No secret, token, private key, service-role key, or credential is committed.
- [ ] Authorization impact reviewed.
- [ ] Data/migration impact reviewed; rollback defined where applicable.
- [ ] Existing working behavior preserved unless intentionally changed.

## Verification
- [ ] `npm ci --ignore-scripts`
- [ ] Foundation verification passes.
- [ ] Secret scan passes.
- [ ] Product gate passes.
- [ ] TypeScript check passes.
- [ ] Production build passes.
- [ ] Relevant tests added/run.

## UI / accessibility / live QA
For UI-affecting changes:
- [ ] Keyboard/focus behavior checked.
- [ ] Mobile/tablet/desktop/wide behavior checked.
- [ ] Loading/empty/error states checked.
- [ ] Live preview/production evidence attached when the gate requires it.

## Evidence
Attach logs, screenshots, URLs, diffs, advisor output, or other proof appropriate to the change.
