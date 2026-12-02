import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb } from '@/lib/db';
import { runMigrations } from '@/lib/db/migrate';
import { auditLogs } from '@/lib/db/schema';
import { settingsUpdateSchema } from '@/lib/services/schemas';
import { updateSiteSettings } from '@/lib/services/settings';
import { buildSiteSettingsRow, STUDIO_PROFILE } from '@/lib/seed/studio-profile';
import { seedStudioDatabase } from '@/lib/seed';
import { createHarness } from './service-harness';

const REPO = process.cwd();
const POLICY_MIGRATION = '0008_policy_version_effective_date.sql';

function readSource(relative: string): string {
  return fs.readFileSync(path.join(REPO, relative), 'utf8');
}

function expectPolicyMetadataWiring(relative: string): void {
  const source = readSource(relative);
  expect(source).toContain('studio.policyVersion');
  expect(source).toContain('studio.policyEffectiveDate');
  expect(source).toContain('Effective');
  expect(source).toContain('Version');
  expect(source).not.toContain('new Date(');
  expect(source).not.toContain('updatedAt');
  expect(source).not.toContain('Last updated');
  expect(source).not.toContain('Omnilert Lab');
  expect(source).not.toContain('Mehrshad Hamavandy');
  expect(source).not.toContain('owner@omnilertlab.com');
}

describe('policy version and effective date are persisted settings', () => {
  it('seeds the fixed policy defaults rather than deriving them from the seed clock', () => {
    expect(STUDIO_PROFILE.policyVersion).toBe('1.0');
    expect(STUDIO_PROFILE.policyEffectiveDate).toBe('2026-11-28');
    expect(buildSiteSettingsRow('settings-early', 0)).toMatchObject({
      policyVersion: '1.0',
      policyEffectiveDate: '2026-11-28',
    });
    expect(buildSiteSettingsRow('settings-late', Date.UTC(2035, 0, 1))).toMatchObject({
      policyVersion: '1.0',
      policyEffectiveDate: '2026-11-28',
    });
  });

  it('accepts an explicit policy version and ISO calendar date', () => {
    const parsed = settingsUpdateSchema.safeParse({
      policyVersion: '2.1',
      policyEffectiveDate: '2027-02-01',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({ policyVersion: '2.1', policyEffectiveDate: '2027-02-01' });
    }
  });

  it('rejects an impossible policy effective date', () => {
    expect(settingsUpdateSchema.safeParse({ policyEffectiveDate: '2027-02-30' }).success).toBe(false);
  });

  it('rejects a blank policy version', () => {
    expect(settingsUpdateSchema.safeParse({ policyVersion: '   ' }).success).toBe(false);
  });

  it('maps both persisted columns into the public studio profile', () => {
    const source = readSource('src/lib/content/studio.ts');
    expect(source).toContain('policyVersion: row.policyVersion');
    expect(source).toContain('policyEffectiveDate: row.policyEffectiveDate');
  });

  it('validates, persists and audits policy metadata edits', async () => {
    const harness = await createHarness();
    try {
      await seedStudioDatabase(harness.db);
      const updated = await updateSiteSettings(harness.context, {
        policyVersion: '2.1',
        policyEffectiveDate: '2027-02-01',
      });
      expect(updated).toMatchObject({ policyVersion: '2.1', policyEffectiveDate: '2027-02-01' });
      const audits = await harness.db.select().from(auditLogs).where(eq(auditLogs.action, 'settings.update'));
      const latest = audits.at(-1);
      expect(latest).toBeDefined();
      expect(JSON.parse(latest?.afterJson ?? '{}')).toMatchObject({
        policyVersion: '2.1',
        policyEffectiveDate: '2027-02-01',
      });
    } finally {
      harness.close();
    }
  });

  it('backfills existing rows with migration 0008 without reusing updated_at', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-policy-migration-'));
    const legacyDir = path.join(dir, 'legacy');
    const shippingDir = path.join(REPO, 'drizzle');
    fs.mkdirSync(legacyDir);
    const handle = createDb('file:' + path.join(dir, 'legacy.db').replace(/\\/g, '/'));
    try {
      for (const file of fs.readdirSync(shippingDir).filter((name) => /^000[0-7]_.*\.sql$/.test(name))) {
        fs.copyFileSync(path.join(shippingDir, file), path.join(legacyDir, file));
      }
      await runMigrations(handle.client, legacyDir);
      await handle.client.execute(`INSERT INTO site_settings
        (id, studio_name, studio_short_name, legal_entity_name, tagline, hero_headline, hero_subheadline, primary_domain, support_email, accent_hex, created_at, updated_at)
        VALUES ('legacy-settings', 'Operator Studio', 'Operator', 'Operator Studio', 'Keep me', 'Keep me', 'Keep me', 'legacy.example', 'owner@legacy.example', '#000000', 40, 41)`);
      const upgraded = await runMigrations(handle.client, shippingDir);
      expect(upgraded.applied).toContain(POLICY_MIGRATION);
      const rows = await handle.client.execute('SELECT policy_version, policy_effective_date, updated_at FROM site_settings WHERE id = ?', ['legacy-settings']);
      expect(rows.rows[0]).toMatchObject({
        policy_version: '1.0',
        policy_effective_date: '2026-11-28',
        updated_at: 41,
      });
    } finally {
      handle.close();
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // Windows can retain the native LibSQL handle briefly after close.
      }
    }
  });

  it('records migrations 0007 and 0008 in the Drizzle journal', () => {
    const journal = JSON.parse(readSource('drizzle/meta/_journal.json')) as { entries: Array<{ tag: string }> };
    expect(journal.entries.map((entry) => entry.tag)).toEqual(expect.arrayContaining([
      '0007_source_first_visual_defaults',
      '0008_policy_version_effective_date',
    ]));
  });

  it('exposes both editable fields in the admin settings form and action', () => {
    const page = readSource('src/app/(admin)/admin/(dashboard)/settings/page.tsx');
    const action = readSource('src/app/(admin)/_actions/admin-actions.ts');
    expect(page).toContain('name="policyVersion"');
    expect(page).toContain('defaultValue={settings.policyVersion}');
    expect(page).toContain('name="policyEffectiveDate"');
    expect(page).toContain('defaultValue={settings.policyEffectiveDate}');
    expect(action).toContain('"policyVersion"');
    expect(action).toContain('"policyEffectiveDate"');
  });
});

describe('public policy pages use persisted policy metadata', () => {
  it.each([
    'src/app/(public)/privacy/page.tsx',
    'src/app/(public)/terms/page.tsx',
    'src/app/(public)/accessibility/page.tsx',
    'src/app/(public)/disclosures/page.tsx',
    'src/app/(public)/privacy/my-data/page.tsx',
  ])('renders the stored effective date and version on %s', (relative) => {
    expectPolicyMetadataWiring(relative);
  });
});

describe('policy copy matches the verified implementation', () => {
  it('describes privacy collection, processors, retention and rights without unsupported guarantees', () => {
    const source = readSource('src/app/(public)/privacy/page.tsx');
    const copy = source.toLowerCase();
    for (const phrase of [
      'studio.studioname',
      'studio.legalentityname',
      'studio.supportemail',
      'waitlist',
      'consent',
      'administrator account',
      'session',
      'hashed ip',
      'user agent',
      'audit',
      '/api/telemetry',
      'does not automatically submit pageviews',
      'no tracking or advertising cookies',
      'foundry_session',
      'httponly',
      'foundry_csrf',
      '12 hours',
      'one hour',
      'vercel',
      'turso',
      'upstash',
      'cloudflare r2',
      'resend',
      'github',
      'groq',
      'openai',
      'anthropic',
      'local mock',
      'unsubscribe',
      'does not delete',
      'no automatic expiry',
      'manual',
      'not automatically rotated',
      '30 minutes',
      'backups',
      'aim to process',
    ]) {
      expect(copy, 'missing privacy disclosure: ' + phrase).toContain(phrase);
    }
    expect(copy).not.toContain('90 days');
    expect(copy).not.toContain('12 months');
    expect(copy).not.toContain('rotated within 30 days');
    expect(copy).not.toContain('active providers are listed');
    expect(copy).not.toContain('requests are honoured within 30 days');
  });

  it('keeps terms tied to the legal entity and configured automated-access limits', () => {
    const source = readSource('src/app/(public)/terms/page.tsx');
    const copy = source.toLowerCase();
    expect(source).toContain('studio.legalEntityName');
    expect(copy).toContain('configured rate limits');
    expect(copy).toContain('as is');
    expect(copy).toContain('maximum extent permitted by law');
    expect(copy).not.toContain('reasonable rates');
  });

  it('states the measured accessibility scope and unverified areas', () => {
    const source = readSource('src/app/(public)/accessibility/page.tsx');
    const copy = source.toLowerCase();
    for (const phrase of [
      'studio.supportemail',
      'wcag 2.2',
      'selected routes',
      'selected viewports',
      'serious',
      'critical',
      'automated keyboard',
      'selected flows',
      'no documented manual screen-reader testing',
      'do not establish full conformance',
      'admin',
      'under development',
      'wide tables',
      'horizontal scrolling',
      '320px',
      'unverified',
      'aim to respond',
      'five working days',
    ]) {
      expect(copy, 'missing accessibility disclosure: ' + phrase).toContain(phrase);
    }
    expect(copy).not.toContain('manual keyboard and screen-reader checks are documented');
    expect(copy).not.toContain('no keyboard traps');
  });

  it('describes AI review, copilot controls, monetisation and evidence limits truthfully', () => {
    const source = readSource('src/app/(public)/disclosures/page.tsx');
    const copy = source.toLowerCase();
    for (const phrase of [
      'studio.studioname',
      'studio.foundername',
      'studio.supportemail',
      'drafting',
      'code',
      'responsible for review and release',
      'copilot',
      'authenticated',
      'daily',
      'estimated-cost cap',
      'staged',
      'not forced by default',
      'no advertising',
      'affiliate',
      'sponsored placements',
      'selected technical checks',
      'do not independently verify every',
      'human-review',
    ]) {
      expect(copy, 'missing disclosure: ' + phrase).toContain(phrase);
    }
    expect(copy).not.toContain('every ai-produced change');
    expect(copy).not.toContain('platform copilot features are opt-in');
  });

  it('limits my-data self-service to matching waitlist rows and explains exclusions', () => {
    const source = readSource('src/app/(public)/privacy/my-data/page.tsx');
    const copy = source.toLowerCase();
    for (const phrase of [
      'studio.supportemail',
      'administrator account',
      'session',
      'audit',
      '/api/telemetry',
      'does not automatically submit pageviews',
      'waitlist records matching your email',
      '30 minutes',
      'audit metadata',
      'backups',
      'aim to process',
      '30 days',
    ]) {
      expect(copy, 'missing my-data disclosure: ' + phrase).toContain(phrase);
    }
    expect(copy).not.toContain('only stores data you submitted yourself');
    expect(copy).not.toContain('every record associated with your email');
  });
});
