import { env } from '../config/env.js';

const LOCAL_DEV_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function getAllowedOrigins(): string[] {
  return env.FRONTEND_URL.split(',')
    .map((item) => item.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;

  const normalized = origin.replace(/\/$/, '');
  if (getAllowedOrigins().includes(normalized)) {
    return true;
  }

  // Em desenvolvimento local, evita bloqueio de CORS/cookie quando o Vite alterna entre 5173 e 5174
  if (env.NODE_ENV === 'development' && LOCAL_DEV_ORIGIN_PATTERN.test(normalized)) {
    return true;
  }

  return false;
}
