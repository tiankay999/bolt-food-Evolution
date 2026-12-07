import 'dotenv/config';

/** Typed access to environment variables. See .env.example. */
export const env = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGO_URI ?? '',
  jwtSecret: process.env.JWT_SECRET ?? '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
};

/** Fails fast with a clear message when a required variable is missing. */
export function assertEnv(...keys: ('mongoUri' | 'jwtSecret')[]) {
  const names = { mongoUri: 'MONGO_URI', jwtSecret: 'JWT_SECRET' };
  const missing = keys.filter((k) => !env[k]).map((k) => names[k]);
  if (missing.length) {
    console.error(`Missing ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}
