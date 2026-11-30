import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3333),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter no mínimo 32 caracteres'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  GEOCODING_PROVIDER: z.enum(['osm', 'google', 'mock']).default('osm'),
  ROUTING_PROVIDER: z.enum(['osrm', 'ors', 'google', 'local']).default('osrm'),
  ORS_API_KEY: z.string().optional().default(''),
  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  NOMINATIM_USER_AGENT: z.string().default('ControleRotasMVP/1.0 (contato@local.dev)'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Variáveis de ambiente inválidas:', parsed.error.flatten().fieldErrors);
  throw new Error('Falha ao validar variáveis de ambiente.');
}

export const env = parsed.data;
