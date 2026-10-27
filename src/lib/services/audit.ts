/**
 * Audit trail ([DB-5], [SEC-1]).
 *
 * Every service mutation appends one `audit_logs` row inside the same
 * transaction as the change it describes: actor, action, entity, before/after
 * JSON. If the transaction rolls back, the audit row disappears with it, so the
 * log can never claim a change that did not happen.
 */
import { createId } from '@/lib/ids';
import { auditLogs } from '@/lib/db/schema';
import type { DbExecutor } from '@/lib/db';
import { nowMs, type ServiceContext } from '@/lib/services/context';

export type AuditAction =
  | 'project.create'
  | 'project.update'
  | 'project.publish'
  | 'project.unpublish'
  | 'project.archive'
  | 'project.restore'
  | 'project.soft_delete'
  | 'project.purge'
  | 'project.reorder'
  | 'project.clone'
  | 'project.feature'
  | 'project.visibility'
  | 'project.status'
  | 'revision.create'
  | 'revision.restore'
  | 'doc.create'
  | 'doc.update'
  | 'doc.delete'
  | 'doc.publish'
  | 'doc.reorder'
  | 'release.create'
  | 'release.update'
  | 'release.publish'
  | 'roadmap.create'
  | 'roadmap.update'
  | 'roadmap.delete'
  | 'roadmap.convert'
  | 'settings.update'
  | 'proposal.submit'
  | 'proposal.approve'
  | 'proposal.reject'
  | 'publishing.scheduled'
  | 'ai.run'
  | 'ai.cache_hit'
  | 'ai.blocked'
  | 'ai.fallback'
  | 'webhook.github'
  | 'webhook.deploy'
  | 'webhook.delivery'
  | 'webhook.outbound'
  | 'waitlist.signup'
  | 'waitlist.confirm'
  | 'waitlist.unsubscribe'
  | 'media.upload'
  | 'media.delete'
  | 'waitlist.export'
  | 'waitlist.erase'
  | 'api.request';

export interface AuditInput {
  readonly action: AuditAction;
  readonly entityType: string;
  readonly entityId: string;
  readonly before?: unknown;
  readonly after?: unknown;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Serialises audit payloads defensively: unknown/bigint/cyclic values become strings. */
function safeJson(value: unknown): string {
  if (value === undefined) return '{}';
  try {
    return JSON.stringify(value) ?? '{}';
  } catch {
    return JSON.stringify({ unserialisable: true });
  }
}

/** Appends one audit row through the executor (same transaction as the change). */
export async function recordAudit(
  executor: DbExecutor,
  context: ServiceContext,
  input: AuditInput,
): Promise<string> {
  const id = createId(nowMs(context));
  await executor.insert(auditLogs).values({
    id,
    actorType: context.actor.type,
    actorId: context.actor.id,
    actorLabel: context.actor.label,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    beforeJson: safeJson(input.before),
    afterJson: safeJson(input.after),
    metadataJson: safeJson(input.metadata ?? {}),
    createdAt: nowMs(context),
  });
  return id;
}
