---
status: completed
pipeline_phase: null
plan: null
base_ref: null
perspectives: null
max_refine_rounds: 3
retries_remaining: 1
check_command: "LICENSE_API_BASE_URL=https://api.sutto.example.com LICENSE_PURCHASE_URL=https://x7c1.github.io/sutto/pricing npm run build:release && npm run check:strict && npm run test:run && ! grep -rqE 'license_key|device_id|device_label|activation_id|valid_until|devices_used|devices_limit|deactivated_device' --exclude='*.test.ts' src/"
assignee: null
branch: task/0101-1506-camel-case-license-api-properties
created_at: 2027-01-01T06:06:00Z
updated_at: 2027-01-01T06:11:20Z
---

# refactor(licensing): write license API JSON property names in camelCase

## Overview

The JSON bodies the extension exchanges with the license server use
snake_case property names (`license_key`, `valid_until`, ...). The license
server's contract writes JSON property names in lowerCamelCase instead, and
the server is not published yet, so the client changes now, before any
release talks to it.

Each snake_case name maps to the lowerCamelCase form of the same words; no
name is otherwise changed:

| Body | Before | After |
|---|---|---|
| Activation request | `license_key`, `device_id`, `device_label` | `licenseKey`, `deviceId`, `deviceLabel` |
| Validation request (and the probe, which sends empty strings) | `license_key`, `activation_id` | `licenseKey`, `activationId` |
| Activation success response | `activation_id`, `valid_until`, `devices_used`, `devices_limit`, `deactivated_device` | `activationId`, `validUntil`, `devicesUsed`, `devicesLimit`, `deactivatedDevice` |
| Validation success response | `valid_until` | `validUntil` |

Files:

- `src/infra/api/license-api-request.ts`: the `ActivationRequest` and
  `ValidationRequest` interfaces and the three builders
  (`buildActivationRequest`, `buildValidationRequest`, `buildProbeRequest`).
- `src/infra/api/license-api-response.ts`: `parseActivationSuccess` and
  `parseValidationSuccess` read the camelCase names. A body that carries
  only the old snake_case names no longer parses (it is a malformed success
  body, classified as no response, as any other malformed body is).
- The tests of both modules (`license-api-request.test.ts`,
  `license-api-response.test.ts`), including the test names that mention a
  property. Add a case showing that a validation body with only the old
  `valid_until` is not a success.

Do not change:

- The reason codes (`INVALID_LICENSE_KEY`, ...) and the `type` field of a
  4xx body. Codes stay in upper snake_case.
- The request paths, the HTTP status classification, or any behavior of
  the license gate.
- Files under `docs/plans/` and `docs/tasks/` other than this one; they
  record earlier work.

If a document outside those directories describes the request or response
bodies with snake_case property names, update it to match.

What is protected, and why:

- **The gate's decisions must not change.** Only the JSON spelling moves.
  No test that asserts a license state may change its expectation.

## Acceptance criteria

### Automated (pipeline-verified)

- [x] The release build, strict lint and tests pass.
- [x] No file under `src/` other than tests mentions any of the old
      snake_case property names.

### Before merge (verified outside the check command)

(none)
