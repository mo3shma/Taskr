import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// The placeholder only lets the app build without a database; queries fail until DATABASE_URL is set.
const url = process.env.DATABASE_URL ?? "postgres://placeholder:placeholder@localhost/placeholder";

export const db = drizzle(neon(url), { schema });
