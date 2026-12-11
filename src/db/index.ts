import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// The placeholder only lets the app build without a database; queries fail until DATABASE_URL is set.
const url = process.env.DATABASE_URL ?? "postgres://placeholder:placeholder@localhost/placeholder";

// Local Postgres (tests and simulations) uses a normal TCP pool; Neon uses its HTTP driver.
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

const neonDb = () => drizzleNeon(neon(url), { schema });

// Both drivers share the same query API; the cast keeps one type for callers.
export const db = (isLocal
  ? drizzlePg(new Pool({ connectionString: url, max: 10 }), { schema })
  : neonDb()) as unknown as ReturnType<typeof neonDb>;
