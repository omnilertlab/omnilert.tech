-- Migration: 0001_ai_and_schema_repair
-- directive: idempotent-columns
--
-- Adds the copilot columns ([AI-2] cache key, [AI-6] daily budget) and repairs
-- databases that were created before "users"."recovery_codes_json" ([SEC-2]) was
-- added to 0000_init.sql. A database keeps its 0000 row in __migrations, so the
-- repair has to reach it from here.
--
-- The runner sees the "idempotent-columns" directive above and applies the file
-- statement by statement, ignoring only the "duplicate column name" error an
-- ALTER TABLE raises on a database that already has the column. That makes one
-- file correct for a fresh install, a pre-P4 install and an up-to-date install.

ALTER TABLE "users" ADD COLUMN "recovery_codes_json" text NOT NULL DEFAULT '[]';

ALTER TABLE "site_settings" ADD COLUMN "ai_daily_budget_usd" real NOT NULL DEFAULT 2;

ALTER TABLE "ai_runs" ADD COLUMN "cache_key" text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "ai_runs_cache_key_idx" ON "ai_runs" ("cache_key");
