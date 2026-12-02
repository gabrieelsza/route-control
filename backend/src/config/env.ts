import 'dotenv/config';
import { z } from 'zod';

const frontendUrlSchema = z
  .string()
  .default('http://localhost:5174')
  .refine(
    (value) => {
      const urls = value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (urls.length === 0) return false;
      return urls.every((url) => {
        try {
          new URL(url);
          return true;
        } catch {
          return false;
        }
      });
    },
    { message: 'FRONTEND_URL deve conter uma ou mais URLs válidas separadas por vírgula.' }
  );

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(2550),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter no mínimo 32 caracteres'),
  FRONTEND_URL: frontendUrlSchema,
  COOKIE_SAME_SITE: z.enum(['lax', 'none', 'strict']).default('lax'),
  COOKIE_DOMAIN: z.string().trim().optional().default(''),
  GEOCODING_PROVIDER: z.enum(['osm', 'google', 'mock']).default('osm'),
  ROUTING_PROVIDER: z.enum(['osrm', 'ors', 'google', 'local']).default('osrm'),
  ORS_API_KEY: z.string().optional().default(''),
  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  NOMINATIM_USER_AGENT: z.string().default('ControleRotasMVP/1.0 (contato@local.dev)'),
  TRACKING_INACTIVITY_THRESHOLD_MINUTES: z.coerce.number().int().min(1).max(120).default(5),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Variáveis de ambiente inválidas:', parsed.error.flatten().fieldErrors);
  throw new Error('Falha ao validar variáveis de ambiente.');
}

export const env = parsed.data;
