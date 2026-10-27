import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { mediaAssets, projects } from '@/lib/db/schema';
import { createId } from '@/lib/ids';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { conflict, notFound, validationError } from '@/lib/services/errors';
import { nowMs, withDb, type ServiceContext } from '@/lib/services/context';
import { recordAudit } from '@/lib/services/audit';

export type MediaAssetRow = typeof mediaAssets.$inferSelect;

export interface AssetUploadInput {
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
  readonly altText: string;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly focalX?: number;
  readonly focalY?: number;
  readonly projectId?: string | null;
}

/** Computes hex-encoded SHA-256 checksum for content deduplication ([MED-4]). */
export function computeChecksum(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Uploads a media asset with validation, SHA-256 deduplication, and focal-point tracking
 * ([MED-3], [MED-4]).
 */
export async function registerMediaAsset(
  context: ServiceContext,
  input: AssetUploadInput,
): Promise<{ readonly asset: MediaAssetRow; readonly deduplicated: boolean }> {
  // [MED-3] Required altText
  if (!input.altText || input.altText.trim().length === 0) {
    throw validationError('media asset requires non-empty alt_text ([MED-3])');
  }

  // [MED-3] Focal point bounds [0, 1]
  const focalX = input.focalX ?? 0.5;
  const focalY = input.focalY ?? 0.5;
  if (focalX < 0 || focalX > 1 || focalY < 0 || focalY > 1) {
    throw validationError('focal_x and focal_y must be bounded in [0, 1] ([MED-3])');
  }

  const checksum = computeChecksum(input.bytes);

  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);

    // [MED-4] Content-hash deduplication: return existing record if identical bytes exist
    const existing = await executor.select().from(mediaAssets).where(eq(mediaAssets.checksumSha256, checksum)).limit(1);
    if (existing[0]) {
      return { asset: existing[0], deduplicated: true };
    }

    const now = nowMs(txContext);
    const id = createId(now);
    const key = 'assets/' + id + '/' + input.filename;

    const insertedRow = (await tx
      .insert(mediaAssets)
      .values({
        id,
        key,
        filename: input.filename,
        contentType: input.contentType,
        byteSize: input.bytes.byteLength,
        checksumSha256: checksum,
        width: input.width ?? null,
        height: input.height ?? null,
        altText: input.altText.trim(),
        focalX,
        focalY,
        projectId: input.projectId ?? null,
        uploadedBy: context.actor.label,
        createdAt: now,
      })
      .returning())[0];

    if (!insertedRow) throw notFound('media_asset', id);

    await recordAudit(executor, txContext, {
      action: 'media.upload',
      entityType: 'media_asset',
      entityId: id,
      after: { id, filename: input.filename, checksum },
    });

    return { asset: insertedRow, deduplicated: false };
  });
}

/**
 * Deletes a media asset after checking for active references ([MED-5]).
 */
export async function deleteMediaAsset(context: ServiceContext, id: string): Promise<void> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);

    const asset = await executor.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
    if (!asset[0]) throw notFound('media_asset', id);

    // [MED-5] Reference tracking across projects: refuse deletion if used as logo
    const referencingProjects = await executor.select({ id: projects.id, name: projects.name }).from(projects).where(eq(projects.logoAssetId, id));
    if (referencingProjects.length > 0) {
      throw conflict(
        'cannot delete media asset ' + id + ': referenced by project(s) ' + referencingProjects.map((p) => p.name).join(', ') + ' ([MED-5])',
      );
    }

    await tx.delete(mediaAssets).where(eq(mediaAssets.id, id));

    await recordAudit(executor, txContext, {
      action: 'media.delete',
      entityType: 'media_asset',
      entityId: id,
      before: { id, filename: asset[0].filename },
    });
  });
}
