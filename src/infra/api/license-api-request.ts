/**
 * Request paths and bodies sent to the license server.
 *
 * Kept free of GJS imports so it can be unit tested without GNOME Shell.
 */

import type { ActivationId, DeviceId, LicenseKey } from '../../domain/licensing/index.js';

export const ACTIVATE_PATH = '/v1/license/activate';
export const VALIDATE_PATH = '/v1/license/validate';

export interface ActivationRequest {
  licenseKey: string;
  deviceId: string;
  deviceLabel: string;
}

export interface ValidationRequest {
  licenseKey: string;
  activationId: string;
}

export function buildActivationRequest(
  licenseKey: LicenseKey,
  deviceId: DeviceId,
  deviceLabel: string
): ActivationRequest {
  return {
    licenseKey: licenseKey.toString(),
    deviceId: deviceId.toString(),
    deviceLabel: deviceLabel,
  };
}

export function buildValidationRequest(
  licenseKey: LicenseKey,
  activationId: ActivationId
): ValidationRequest {
  return {
    licenseKey: licenseKey.toString(),
    activationId: activationId.toString(),
  };
}

/**
 * Body of the request that asks the license server whether it is there.
 * The empty strings cannot go through LicenseKey or ActivationId, which
 * reject them, so the body is built from plain strings.
 */
export function buildProbeRequest(): ValidationRequest {
  return { licenseKey: '', activationId: '' };
}
