import "server-only";
import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema";

// libSQL works both locally (file: URL) and on Vercel (Turso libsql:// URL + token).
const rawUrl = process.env.DATABASE_URL ?? "file:./data/app.db";
const authToken = process.env.DATABASE_AUTH_TOKEN;

// For a local file URL, resolve to an absolute path and ensure the dir exists.
let url = rawUrl;
if (rawUrl.startsWith("file:")) {
  const rel = rawUrl.slice(5);
  const abs = path.isAbsolute(rel) ? rel : path.join(process.cwd(), rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  url = `file:${abs}`;
}

const client = createClient({ url, authToken });

export const db = drizzle(client, { schema });
export { client };
export * from "./schema";
