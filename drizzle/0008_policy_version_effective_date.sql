-- directive: idempotent-columns
-- Persist policy publication metadata independently from settings.updated_at.
ALTER TABLE "site_settings" ADD COLUMN "policy_version" text NOT NULL DEFAULT '1.0';
ALTER TABLE "site_settings" ADD COLUMN "policy_effective_date" text NOT NULL DEFAULT '2026-11-28';
