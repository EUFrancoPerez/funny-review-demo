import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1).default('postgres://brewly:brewly@localhost:5432/brewly'),
  PAYBRIDGE_API_URL: z.string().url().default('https://api.paybridge.example/v1'),
  PAYBRIDGE_API_KEY: z.string().min(1).default('pb_test_local'),
  PUBLIC_URL: z.string().url().default('http://localhost:5173'),
});

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  paybridge: { apiUrl: string; apiKey: string };
  publicUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.parse(env);
  return {
    env: parsed.NODE_ENV,
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    paybridge: { apiUrl: parsed.PAYBRIDGE_API_URL, apiKey: parsed.PAYBRIDGE_API_KEY },
    publicUrl: parsed.PUBLIC_URL,
  };
}

export const config = loadConfig();
