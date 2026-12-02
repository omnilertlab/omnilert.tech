-- Incremental migration: founder identity and honest public-content provenance.
ALTER TABLE "site_settings" ADD COLUMN "founder_name" text NOT NULL DEFAULT 'Mehrshad Hamavandy';
ALTER TABLE "site_settings" ADD COLUMN "founder_role" text NOT NULL DEFAULT 'Founder & software developer';
ALTER TABLE "site_settings" ADD COLUMN "founder_bio" text NOT NULL DEFAULT 'Mehrshad Hamavandy founded Omnilert Lab and builds its software platform.';
ALTER TABLE "site_settings" ADD COLUMN "founder_profile_url" text NOT NULL DEFAULT 'https://github.com/omnilertlab';
ALTER TABLE "site_settings" ADD COLUMN "founder_same_as_json" text NOT NULL DEFAULT '["https://github.com/omnilertlab"]';

ALTER TABLE "projects" ADD COLUMN "content_origin" text NOT NULL DEFAULT 'manual';
CREATE INDEX IF NOT EXISTS "projects_content_origin_idx" ON "projects" ("content_origin");

UPDATE "projects" SET "content_origin" = 'demo' WHERE "slug" IN (
  'aether-queue', 'chronicle-db', 'specter-eval', 'lattice-ui', 'wireframe-mcp',
  'vaulthouse', 'edge-pulse', 'foundry-blueprint', 'quantum-ledger'
);

UPDATE "site_settings" SET
  "studio_name" = 'Omnilert Lab',
  "studio_short_name" = 'Omnilert',
  "legal_entity_name" = 'Omnilert Lab',
  "tagline" = 'Software by Mehrshad Hamavandy, built in the open with clear engineering decisions.',
  "hero_headline" = 'I build useful software and show how it works.',
  "hero_subheadline" = 'Omnilert Lab is Mehrshad Hamavandy''s engineering workspace for production-minded web platforms, tools and documented source code.',
  "primary_domain" = 'omnilertlab.com',
  "support_email" = 'owner@omnilertlab.com',
  "updated_at" = "updated_at"
WHERE "studio_name" = 'Atelier Foundry';
