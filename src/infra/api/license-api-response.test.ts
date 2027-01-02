import { describe, expect, it } from 'vitest';
import { LICENSE_REJECTION_REASONS } from '../../domain/licensing/index.js';
import {
  classifyLicenseApiResponse,
  LICENSE_PROBLEM_TYPE_PREFIX,
  parseActivationSuccess,
  parseValidationSuccess,
} from './license-api-response.js';

const VALID_VALIDATION_BODY = JSON.stringify({
  validUntil: '2026-12-31T00:00:00Z',
});

const VALID_ACTIVATION_BODY = JSON.stringify({
  activationId: '550e8400-e29b-41d4-a716-446655440000',
  validUntil: '2026-12-31T00:00:00Z',
  devicesUsed: 2,
  devicesLimit: 3,
  deactivatedDevice: null,
});

const PROBLEM_JSON = 'application/problem+json';

function classify(statusCode: number, bodyText: string, contentType: string | null = PROBLEM_JSON) {
  return classifyLicenseApiResponse(statusCode, contentType, bodyText, parseValidationSuccess);
}

function problem(type: unknown): string {
  return JSON.stringify({ type, title: 'Rejected', status: 400 });
}

function problemType(reason: string): string {
  return `${LICENSE_PROBLEM_TYPE_PREFIX}${reason}`;
}

describe('classifyLicenseApiResponse', () => {
  describe('2xx', () => {
    it('is a success for a validation body with only validUntil', () => {
      expect(classify(200, VALID_VALIDATION_BODY)).toEqual({
        kind: 'success',
        data: { validUntil: new Date('2026-12-31T00:00:00Z') },
      });
    });

    it('ignores unknown fields in a validation body', () => {
      const body = JSON.stringify({ ...JSON.parse(VALID_VALIDATION_BODY), unknown_field: 42 });

      expect(classify(200, body)).toEqual({
        kind: 'success',
        data: { validUntil: new Date('2026-12-31T00:00:00Z') },
      });
    });

    it('is a success for an activation body', () => {
      const outcome = classifyLicenseApiResponse(
        200,
        'application/json',
        VALID_ACTIVATION_BODY,
        parseActivationSuccess
      );

      expect(outcome.kind).toBe('success');
      if (outcome.kind === 'success') {
        expect(outcome.data.activationId.toString()).toBe('550e8400-e29b-41d4-a716-446655440000');
        expect(outcome.data.devicesUsed).toBe(2);
        expect(outcome.data.devicesLimit).toBe(3);
        expect(outcome.data.deactivatedDevice).toBeNull();
      }
    });

    it.each([
      ['an empty body', ''],
      ['a non-JSON body', '<html>OK</html>'],
      ['a JSON body that is not an object', '"ok"'],
      ['a body without validUntil', JSON.stringify({ unknown_field: 'x' })],
      ['a body with an unparsable date', JSON.stringify({ validUntil: 'not a date' })],
      [
        'a body with valid_until in snake_case instead of validUntil',
        JSON.stringify({ valid_until: '2026-12-31T00:00:00Z' }),
      ],
    ])('is no response for %s', (_label, body) => {
      expect(classify(200, body)).toEqual({ kind: 'no-response' });
    });

    it('is no response for an activation body with a malformed activation id', () => {
      const body = JSON.stringify({ ...JSON.parse(VALID_ACTIVATION_BODY), activationId: 'x' });

      expect(
        classifyLicenseApiResponse(200, 'application/json', body, parseActivationSuccess)
      ).toEqual({
        kind: 'no-response',
      });
    });
  });

  describe('4xx', () => {
    it.each([
      [
        'https://api.porta.module.codes/problems/licensing/invalid-license-key',
        'invalid-license-key',
      ],
      [
        'https://api.porta.module.codes/problems/licensing/invalid-activation',
        'invalid-activation',
      ],
      ['https://api.porta.module.codes/problems/licensing/license-expired', 'license-expired'],
      ['https://api.porta.module.codes/problems/licensing/license-cancelled', 'license-cancelled'],
      [
        'https://api.porta.module.codes/problems/licensing/device-deactivated',
        'device-deactivated',
      ],
    ])('is rejected for the problem type %s', (type, reason) => {
      expect(classify(400, problem(type))).toEqual({ kind: 'rejected', reason });
    });

    it('is rejected for other 4xx status codes with a known problem type', () => {
      expect(classify(403, problem(problemType('license-expired')))).toEqual({
        kind: 'rejected',
        reason: 'license-expired',
      });
    });

    it('ignores extension members of a problem details body', () => {
      const body = JSON.stringify({
        type: problemType('license-expired'),
        title: 'License expired',
        status: 403,
        detail: 'The subscription ended.',
        instance: '/v1/license/validate',
        expiredAt: '2026-12-31T00:00:00Z',
      });

      expect(classify(403, body)).toEqual({ kind: 'rejected', reason: 'license-expired' });
    });

    it.each([
      ['with a charset parameter', 'application/problem+json; charset=utf-8'],
      ['in upper case', 'APPLICATION/PROBLEM+JSON'],
      ['in mixed case with a parameter', 'Application/Problem+Json;charset=UTF-8'],
      ['with surrounding whitespace', ' application/problem+json ; charset=utf-8'],
    ])('accepts a problem details Content-Type %s', (_label, contentType) => {
      expect(classify(400, problem(problemType('invalid-activation')), contentType)).toEqual({
        kind: 'rejected',
        reason: 'invalid-activation',
      });
    });

    it.each([
      ['application/json', 'application/json'],
      ['text/html', 'text/html'],
      ['no Content-Type', null],
      ['a look-alike media type', 'application/problem+jsonx'],
    ])('is no response for a known problem type under %s', (_label, contentType) => {
      for (const reason of LICENSE_REJECTION_REASONS) {
        expect(classify(400, problem(problemType(reason)), contentType)).toEqual({
          kind: 'no-response',
        });
      }
    });

    it.each([404, 410])('is no response for %i whatever the body', (status) => {
      expect(classify(status, '')).toEqual({ kind: 'no-response' });
      expect(classify(status, '<html>Not Found</html>', 'text/html')).toEqual({
        kind: 'no-response',
      });
      for (const reason of LICENSE_REJECTION_REASONS) {
        expect(classify(status, problem(problemType(reason)))).toEqual({ kind: 'no-response' });
      }
    });

    it.each([
      ['no body', ''],
      ['a non-JSON body', '<html><body>Bad Request</body></html>'],
      ['about:blank', problem('about:blank')],
      ['an old upper snake_case code', problem('LICENSE_EXPIRED')],
      ['an upper snake_case code under the prefix', problem(problemType('LICENSE_EXPIRED'))],
      ['a bare reason name without the prefix', problem('license-expired')],
      ['an unknown problem type under the prefix', problem(problemType('something-else'))],
      ['the prefix alone', problem(LICENSE_PROBLEM_TYPE_PREFIX)],
      [
        'a problem type of another host',
        problem('https://example.com/problems/licensing/license-expired'),
      ],
      ['a non-string type', problem(42)],
      ['a JSON body without type', JSON.stringify({ title: 'Bad Request', status: 400 })],
      ['a JSON array', JSON.stringify([problemType('invalid-license-key')])],
    ])('is no response for 400 problem details with %s', (_label, body) => {
      expect(classify(400, body)).toEqual({ kind: 'no-response' });
    });
  });

  describe('other status codes', () => {
    it.each([500, 502, 503, 504])('is no response for %i', (status) => {
      expect(classify(status, problem(problemType('license-expired')))).toEqual({
        kind: 'no-response',
      });
    });

    it('is no response for status 0 (transport failure)', () => {
      expect(classify(0, '')).toEqual({ kind: 'no-response' });
    });

    it.each([100, 301, 304])('is no response for %i', (status) => {
      expect(classify(status, VALID_VALIDATION_BODY)).toEqual({ kind: 'no-response' });
    });
  });
});
