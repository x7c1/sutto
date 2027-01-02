---
status: completed
pipeline_phase: null
plan: null
base_ref: null
perspectives: null
max_refine_rounds: 3
retries_remaining: 1
check_command: "LICENSE_API_BASE_URL=https://api.sutto.example.com LICENSE_PURCHASE_URL=https://x7c1.github.io/sutto/pricing npm run build:release && npm run check:strict && npm run test:run && ! grep -rqE 'INVALID_LICENSE_KEY|INVALID_ACTIVATION|LICENSE_EXPIRED|LICENSE_CANCELLED|DEVICE_DEACTIVATED' --exclude='*.test.ts' src/ docs/concepts/ && grep -rqF 'https://api.porta.module.codes/problems/licensing/' src/infra/api/ && grep -rqF 'application/problem+json' src/infra/api/"
assignee: null
branch: task/0102-1505-problem-details-license-errors
created_at: 2027-01-02T06:05:00Z
updated_at: 2027-01-02T07:07:00Z
---

# refactor(licensing): read license server rejections as RFC 9457 problem details

## Overview

The license server reports an authoritative rejection as a 4xx whose JSON
body carries a reason code in `type` (`{"type": "LICENSE_EXPIRED"}`). The
server's contract now returns errors as RFC 9457 problem details instead:
the response is `Content-Type: application/problem+json`, and `type` is a
problem type URI. The server is not published yet, so the client changes
now, before any release talks to it.

The problem types are the current reason codes, renamed to kebab-case under
one URI prefix. No reason is otherwise renamed:

| Before (`type`) | After (`type`) |
|---|---|
| `INVALID_LICENSE_KEY` | `https://api.porta.module.codes/problems/licensing/invalid-license-key` |
| `INVALID_ACTIVATION` | `https://api.porta.module.codes/problems/licensing/invalid-activation` |
| `LICENSE_EXPIRED` | `https://api.porta.module.codes/problems/licensing/license-expired` |
| `LICENSE_CANCELLED` | `https://api.porta.module.codes/problems/licensing/license-cancelled` |
| `DEVICE_DEACTIVATED` | `https://api.porta.module.codes/problems/licensing/device-deactivated` |

The URIs are identifiers and do not depend on the environment: the same
URIs are expected whatever `LICENSE_API_BASE_URL` points at.

Classification of a response (`classifyLicenseApiResponse` in
`src/infra/api/license-api-response.ts`):

- A 4xx (other than 404 and 410) is a rejection only when its
  `Content-Type` is `application/problem+json` (compared case-insensitively,
  ignoring parameters such as `; charset=utf-8`) **and** its body is a JSON
  object whose `type` is one of the five URIs above. It is then a rejection
  with the matching reason.
- A 4xx whose `Content-Type` is not `application/problem+json` came from a
  layer in front of the server (an API gateway, a proxy), and a 4xx with an
  unknown `type` (including `about:blank` and the old upper snake_case
  codes) carries no known reason. Both are handled by the status code alone,
  which for the license gate means no response, as today.
- Success, 404/410, 5xx and transport failures are unchanged. Other members
  of a problem details body (extension members) are ignored.

What to change:

- `src/infra/api/http-license-api-client.ts`: pass the response's
  `Content-Type` (from Soup's response headers) to the classifier along with
  the status code and body.
- `src/infra/api/license-api-response.ts`: take the content type, check it,
  and map the problem type URI to the reason. The URI prefix and the mapping
  live in this infra module; nothing outside `src/infra/` sees a URI.
- `src/domain/licensing/license-server-outcome.ts`: rename the reason values
  to the kebab-case names of the problem types (`'invalid-license-key'`,
  `'invalid-activation'`, `'license-expired'`, `'license-cancelled'`,
  `'device-deactivated'`), so the code's vocabulary matches the contract's,
  and update every use (`license-operations.ts`, the tests, ...). Update
  comments that call these "reason codes" in the `type` field so they
  describe problem types.
- Tests (`license-api-response.test.ts` and the others that build a
  rejection): cover each of the five URIs being classified as its reason; a
  known URI with `application/json` being no response; a body with an old
  upper snake_case code under `application/problem+json` being no response;
  `about:blank` being no response; a `Content-Type` with parameters and in
  another case being accepted.
- `docs/concepts/license/license-status/README.md`: it names the reasons by
  the old codes; name them by the new problem type names instead.

What is protected, and why:

- **The gate's decisions must not change.** Which reason demotes a license
  to which status (`license-expired`, `license-cancelled` and
  `device-deactivated` to expired; `invalid-license-key` and
  `invalid-activation` to invalid), the activation error messages shown to
  the user, the trial probe's treatment, and the no-response handling stay
  as they are. No test that asserts a license state or a message may change
  its expectation other than for the renamed reason values.
- **Request bodies and success bodies are unchanged.** Their camelCase
  property names were settled separately.
- Files under `docs/plans/` and `docs/tasks/` other than this one record
  earlier work; leave them.

## Acceptance criteria

### Automated (pipeline-verified)

- [x] The release build, strict lint and tests pass, including tests that
      classify each of the five problem type URIs under
      `application/problem+json` as its rejection reason, and a known URI
      under another content type, an old upper snake_case code, and
      `about:blank` as no response.
- [x] No file under `src/` other than tests, and no Concept Doc, mentions an
      old upper snake_case reason code.
- [x] The infra layer holds the problem type URI prefix and checks for
      `application/problem+json`.

### Before merge (verified outside the check command)

(none)
