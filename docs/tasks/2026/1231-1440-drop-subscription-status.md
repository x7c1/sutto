---
status: completed
pipeline_phase: null
plan: null
base_ref: null
perspectives: null
max_refine_rounds: 3
retries_remaining: 1
check_command: "LICENSE_API_BASE_URL=https://api.sutto.example.com LICENSE_PURCHASE_URL=https://x7c1.github.io/sutto/pricing npm run build:release && npm run check:strict && npm run test:run && ! grep -rqE 'subscription_status|subscriptionStatus' src/"
assignee: null
branch: task/1231-1440-drop-subscription-status
created_at: 2026-12-31T14:19:50Z
updated_at: 2026-12-31T14:42:00Z
---

# refactor(licensing): drop `subscription_status` from the validation response

## Overview

A successful validation response carries two fields, `valid_until` and
`subscription_status`. The extension never reads the second one: it only
checks that the field is a string, and treats the whole response as
malformed when it is not. Every decision is made from `valid_until` and,
on a rejection, from the reason code.

The license server will not send `subscription_status`. Remove the field
from the client, so that a response with only `valid_until` is a valid
success:

- `src/infra/api/license-api-response.ts`: `parseValidationSuccess` no
  longer reads or checks `subscription_status`. A body with a valid
  `valid_until` and no other field parses as a success. A body that still
  carries `subscription_status` (of any type) also parses as a success;
  unknown fields are ignored.
- `src/operations/licensing/license-api-client.ts`: remove
  `subscriptionStatus` from `ValidationSuccess`.
- Update the tests that build or expect the field
  (`src/infra/api/license-api-response.test.ts`,
  `src/operations/licensing/license-operations.test.ts`). In
  `license-api-response.test.ts`, keep the malformed-body cases meaningful
  after the removal: "a body with missing fields" must still be a body
  without `valid_until`, and add a case showing that a body with only
  `valid_until` parses as a success.

Do not change the activation response, the reason codes, or any behavior
of the license gate. Do not edit files under `docs/plans/`; they record
earlier designs. If a document outside `docs/plans/` describes the
validation response with `subscription_status`, update it to match.

What is protected, and why:

- **The gate's decisions must not change.** The field was never read, so
  removing it must not alter any state transition. No test that asserts a
  license state may change its expectation.

## Acceptance criteria

### Automated (pipeline-verified)

- [x] The release build, strict lint and tests pass.
- [x] No file under `src/` mentions `subscription_status` or
      `subscriptionStatus`.

### Before merge (verified outside the check command)

(none)
