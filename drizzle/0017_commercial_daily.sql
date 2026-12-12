CREATE TABLE IF NOT EXISTS "commercial_daily" (
  "day" date PRIMARY KEY NOT NULL,
  "net" double precision,
  "conv" double precision,
  "spend" double precision,
  "base" double precision,
  "adds" double precision,
  "churn" double precision,
  "gm0" double precision,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
