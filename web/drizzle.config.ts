import type { Config } from "drizzle-kit";

// Local dev → SQLite file. Deploy → set DATABASE_URL=libsql://... and
// DATABASE_AUTH_TOKEN=... to push the schema to Turso (dialect switches to turso).
const authToken = process.env.DATABASE_AUTH_TOKEN;

export default {
  dialect: authToken ? "turso" : "sqlite",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "file:./data/app.db",
    ...(authToken ? { authToken } : {}),
  },
} satisfies Config;
