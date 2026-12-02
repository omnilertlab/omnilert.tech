-- Repair only the exact retired observatory defaults; owner-edited settings survive.
UPDATE "site_settings" SET
  "tagline" = 'Software by Mehrshad Hamavandy, built in the open with clear engineering decisions.',
  "hero_headline" = 'I build useful software and show how it works.',
  "hero_subheadline" = 'Omnilert Lab is Mehrshad Hamavandy''s engineering workspace for production-minded web platforms, tools and documented source code.',
  "accent_hex" = '#2854d9',
  "updated_at" = "updated_at"
WHERE "hero_headline" = 'One org. Every product, live.';

UPDATE "site_settings" SET
  "accent_hex" = '#2854d9',
  "updated_at" = "updated_at"
WHERE "accent_hex" = '#c65d32';
