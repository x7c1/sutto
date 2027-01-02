/**
 * Classification of license server HTTP responses.
 *
 * Kept free of GJS imports so it can be unit tested without GNOME Shell.
 * HTTP status codes, content types, problem type URIs and JSON bodies stay
 * inside this layer; callers only see a LicenseServerOutcome.
 */

import {
  ActivationId,
  type ActivationSuccessData,
  isLicenseRejectionReason,
  type LicenseRejectionReason,
  LicenseServerOutcome,
} from '../../domain/licensing/index.js';
import type { ValidationSuccess } from '../../operations/licensing/index.js';

/**
 * Parses the JSON body of a 2xx response into the expected shape.
 * Returns null when the body does not have that shape.
 */
export type SuccessBodyParser<T> = (body: unknown) => T | null;

/** Prefix of the problem type URIs the license server reports rejections as. */
export const LICENSE_PROBLEM_TYPE_PREFIX = 'https://api.porta.module.codes/problems/licensing/';

/**
 * Classify one HTTP response from the license server.
 *
 * - success: 2xx whose body parses into the expected shape
 * - rejected: 4xx (other than 404 and 410) that is an RFC 9457 problem
 *   details response (`Content-Type: application/problem+json`) whose `type`
 *   is a known license problem type URI
 * - no-response: everything else, such as 404/410 from a retired endpoint,
 *   a 4xx from a layer in front of the server (not problem details), a 4xx
 *   with an unknown problem type, 5xx, or status 0 (transport failure)
 *
 * @param statusCode HTTP status code, or 0 when no HTTP response was received
 * @param contentType Value of the response's Content-Type header, or null when absent
 * @param bodyText Response body as text
 * @param parseSuccess Parser for the body of a 2xx response
 */
export function classifyLicenseApiResponse<T>(
  statusCode: number,
  contentType: string | null,
  bodyText: string,
  parseSuccess: SuccessBodyParser<T>
): LicenseServerOutcome<T> {
  if (statusCode >= 200 && statusCode < 300) {
    const data = parseSuccess(parseJson(bodyText));
    return data === null ? LicenseServerOutcome.noResponse() : LicenseServerOutcome.succeeded(data);
  }

  // A retired or moved endpoint is not an answer from the license server,
  // whatever its body says.
  if (statusCode === 404 || statusCode === 410) {
    return LicenseServerOutcome.noResponse();
  }

  if (statusCode >= 400 && statusCode < 500) {
    // A 4xx that is not problem details came from a layer in front of the
    // license server (an API gateway, a proxy), not from the server itself.
    if (!isProblemJson(contentType)) {
      return LicenseServerOutcome.noResponse();
    }
    const body = parseJson(bodyText);
    const reason = isObject(body) ? rejectionReasonOf(body.type) : null;
    return reason === null
      ? LicenseServerOutcome.noResponse()
      : LicenseServerOutcome.rejected(reason);
  }

  return LicenseServerOutcome.noResponse();
}

/** Parse the body of a successful activation response. */
export function parseActivationSuccess(body: unknown): ActivationSuccessData | null {
  if (!isObject(body)) {
    return null;
  }
  const { activationId, validUntil, devicesUsed, devicesLimit, deactivatedDevice } = body;

  if (
    typeof activationId !== 'string' ||
    typeof devicesUsed !== 'number' ||
    typeof devicesLimit !== 'number' ||
    !(
      deactivatedDevice === null ||
      deactivatedDevice === undefined ||
      typeof deactivatedDevice === 'string'
    )
  ) {
    return null;
  }
  const validUntilDate = parseDate(validUntil);
  if (validUntilDate === null) {
    return null;
  }

  let parsedActivationId: ActivationId;
  try {
    parsedActivationId = new ActivationId(activationId);
  } catch {
    return null;
  }

  return {
    activationId: parsedActivationId,
    validUntil: validUntilDate,
    devicesUsed,
    devicesLimit,
    deactivatedDevice: deactivatedDevice ?? null,
  };
}

/** Parse the body of a successful validation response. */
export function parseValidationSuccess(body: unknown): ValidationSuccess | null {
  if (!isObject(body)) {
    return null;
  }
  const validUntil = parseDate(body.validUntil);
  return validUntil === null ? null : { validUntil };
}

/** Media type of an RFC 9457 problem details body. */
const PROBLEM_JSON_MEDIA_TYPE = 'application/problem+json';

/** Whether a Content-Type header value names the problem details media type. */
function isProblemJson(contentType: string | null): boolean {
  if (contentType === null) {
    return false;
  }
  const mediaType = contentType.split(';', 1)[0].trim().toLowerCase();
  return mediaType === PROBLEM_JSON_MEDIA_TYPE;
}

/** Map a problem type URI to its rejection reason, or null when it is not a known one. */
function rejectionReasonOf(type: unknown): LicenseRejectionReason | null {
  if (typeof type !== 'string' || !type.startsWith(LICENSE_PROBLEM_TYPE_PREFIX)) {
    return null;
  }
  const name = type.slice(LICENSE_PROBLEM_TYPE_PREFIX.length);
  return isLicenseRejectionReason(name) ? name : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string') {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
