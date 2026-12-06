import 'dotenv/config';

/** Typed access to environment variables. See .env.example. */
export const env = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGO_URI ?? '',
  jwtSecret: process.env.JWT_SECRET ?? '',
};
