import type { Writable } from 'node:stream';
import type { FastifyLoggerOptions } from 'fastify';
import type { PinoLoggerOptions } from 'fastify/types/logger.js';

/**
 * RNF-002 (LGPD / Privacidade) & RNF-004 (Observabilidade):
 * Redige qualquer campo sensível (credenciais, cookies, tokens e telefones)
 * para garantir que logs estruturados em JSON nunca vazem PII ou segredos.
 */
export const LOG_REDACT_PATHS: string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  'passwordHash',
  'token',
  'phone',
  'recipientPhone',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.phone',
  '*.recipientPhone',
  'req.body.password',
  'req.body.phone',
  'req.body.recipientPhone',
  'lat',
  'lng',
  '*.lat',
  '*.lng',
  'req.body.lat',
  'req.body.lng',
  'lastLocationLat',
  'lastLocationLng',
  '*.lastLocationLat',
  '*.lastLocationLng',
];

export function createLoggerOptions(
  nodeEnv: string,
  stream?: Writable
): boolean | (FastifyLoggerOptions & PinoLoggerOptions) {
  if (nodeEnv === 'test' && !stream) {
    return false;
  }

  return {
    level: 'info',
    redact: {
      paths: LOG_REDACT_PATHS,
      censor: '[REDACTED]',
    },
    ...(stream ? { stream } : {}),
  };
}
