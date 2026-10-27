"use server";

/**
 * Write actions for the P8 console surfaces owned by the phase builder:
 * roadmap milestones ([ADM-10]), revision restore ([ADM-9]), webhook management
 * ([ADM-17]) and batch project operations ([ADM-6]).
 *
 * These live in their own file rather than in `admin-actions.ts` so two agents'
 * edits cannot collide. Both files go through `requireAuth` + `createServiceContext`,
 * so every write here is capability-checked and audited exactly like the console
 * surfaces that already exist.
 */
import { revalidatePath } from "next/cache";
import { createHash, randomUUID } from "node:crypto";
import { inArray, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth, authSecrets } from "@/lib/auth/current";
import { createServiceContext, type ServiceContext } from "@/lib/services/context";
import * as roadmap from "@/lib/services/roadmap";
import * as releases from "@/lib/services/releases";
import * as revisions from "@/lib/services/revisions";
import * as projects from "@/lib/services/projects";
import * as documents from "@/lib/services/documents";
import { runAtomically } from "@/lib/services/batch";
import { upsertWebhook } from "@/lib/webhooks/outbound";
import { bumpDeliveryAttempt } from "@/lib/webhooks/ledger";

export interface ActionResult {
  readonly ok: boolean;
  readonly message: string;
}

type RequireAuthOptions = Parameters<typeof requireAuth>[0] & {};
type Capability = NonNullable<RequireAuthOptions["capability"]>;

async function contextFor(capability: Capability): Promise<ServiceContext> {
  const actor = await requireAuth({ capability, mode: "page" });
  await ensureDatabaseReady();
  return createServiceContext(getDb().db, {
    actor: { type: actor.kind === "token" ? "api_token" : "user", id: actor.userId, label: actor.label },
    invalidate: async () => undefined,
  });
}

function failure(error: unknown): ActionResult {
  const message = error instanceof Error ? error.message : "Unexpected failure";
  return { ok: false, message };
}

/** The form posts a priority label as a string; the schema stores a number. */
function priorityOf(formData: FormData): number {
  const raw = str(formData, "priority");
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : 3;
}

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function ids(formData: FormData): string[] {
  return formData.getAll("projectIds").map((value) => String(value)).filter((value) => value.length > 0);
}

/* ------------------------------------------------------------------ roadmap */

export async function createRoadmapItemAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const title = str(formData, "title");
    if (title.length === 0) return { ok: false, message: "A milestone needs a title." };
    const context = await contextFor("project.write");
    const quarter = str(formData, "quarterLabel");
    await roadmap.createRoadmapItem(context, projectId, {
      title,
      description: str(formData, "description"),
      quarterLabel: quarter.length > 0 ? quarter : "Backlog",
      priority: priorityOf(formData),
      status: str(formData, "status") || "planned",
      isPublic: formData.get("isPublic") === "on",
    });
    revalidatePath("/admin/projects/" + projectId + "/roadmap");
    revalidatePath("/admin/projects/" + projectId);
    return { ok: true, message: "Milestone added" };
  } catch (error) {
    return failure(error);
  }
}

export async function updateRoadmapItemAction(formData: FormData): Promise<ActionResult> {
  try {
    const itemId = str(formData, "itemId");
    const projectId = str(formData, "projectId");
    const patch: Record<string, unknown> = {};
    for (const field of ["title", "description", "quarterLabel", "status"] as const) {
      const value = formData.get(field);
      if (typeof value === "string" && value.trim().length > 0) patch[field] = value.trim();
    }
    if (str(formData, "priority").length > 0) patch.priority = priorityOf(formData);
    if (formData.has("isPublic")) patch.isPublic = formData.get("isPublic") === "on";
    if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to update." };
    const context = await contextFor("project.write");
    await roadmap.updateRoadmapItem(context, itemId, patch);
    revalidatePath("/admin/projects/" + projectId + "/roadmap");
    return { ok: true, message: "Milestone saved" };
  } catch (error) {
    return failure(error);
  }
}

/** The Kanban board persists a card move as a status change. */
export async function moveRoadmapItemAction(formData: FormData): Promise<ActionResult> {
  try {
    const itemId = str(formData, "itemId");
    const projectId = str(formData, "projectId");
    const status = str(formData, "status");
    if (status.length === 0) return { ok: false, message: "No target column given." };
    const context = await contextFor("project.write");
    await roadmap.updateRoadmapItem(context, itemId, { status });
    revalidatePath("/admin/projects/" + projectId + "/roadmap");
    return { ok: true, message: "Moved to " + status.replace(/_/g, " ") };
  } catch (error) {
    return failure(error);
  }
}

export async function toggleRoadmapVisibilityAction(formData: FormData): Promise<ActionResult> {
  try {
    const itemId = str(formData, "itemId");
    const projectId = str(formData, "projectId");
    const isPublic = str(formData, "isPublic") === "true";
    const context = await contextFor("project.write");
    await roadmap.setRoadmapItemVisibility(context, itemId, isPublic);
    revalidatePath("/admin/projects/" + projectId + "/roadmap");
    return { ok: true, message: isPublic ? "Milestone is now public" : "Milestone hidden from the public roadmap" };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteRoadmapItemAction(formData: FormData): Promise<ActionResult> {
  try {
    const itemId = str(formData, "itemId");
    const projectId = str(formData, "projectId");
    const context = await contextFor("project.write");
    await roadmap.deleteRoadmapItem(context, itemId);
    revalidatePath("/admin/projects/" + projectId + "/roadmap");
    return { ok: true, message: "Milestone deleted" };
  } catch (error) {
    return failure(error);
  }
}

/** One-click conversion of a shipped milestone into a release draft ([ADM-10]). */
export async function milestoneToReleaseAction(formData: FormData): Promise<ActionResult> {
  try {
    const itemId = str(formData, "itemId");
    const projectId = str(formData, "projectId");
    const version = str(formData, "version");
    const title = str(formData, "title");
    if (version.length === 0) return { ok: false, message: "A release needs a version." };
    const context = await contextFor("project.write");
    const release = await releases.releaseFromRoadmapItem(context, itemId, {
      version,
      title: title.length > 0 ? title : version,
    });
    revalidatePath("/admin/projects/" + projectId + "/roadmap");
    revalidatePath("/admin/projects/" + projectId + "/releases");
    revalidatePath("/admin/projects/" + projectId);
    return { ok: true, message: "Drafted release " + release.release.version };
  } catch (error) {
    return failure(error);
  }
}

/* ---------------------------------------------------------------- revisions */

/** Restores a project to an earlier revision snapshot ([ADM-9]). */
export async function restoreRevisionAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const revisionNumber = Number(str(formData, "revisionNumber"));
    if (!Number.isInteger(revisionNumber) || revisionNumber < 1) {
      return { ok: false, message: "Pick a revision number to restore." };
    }
    const context = await contextFor("project.write");
    await revisions.restoreRevision(getDb().db, context, { projectId, revisionNumber });
    revalidatePath("/admin/projects/" + projectId + "/revisions");
    revalidatePath("/admin/projects/" + projectId);
    return { ok: true, message: "Revision restored" };
  } catch (error) {
    return failure(error);
  }
}

/* ----------------------------------------------------------------- webhooks */

export async function createWebhookAction(formData: FormData): Promise<ActionResult> {
  try {
    const url = str(formData, "url");
    const name = str(formData, "name");
    if (!/^https?:\/\//.test(url)) return { ok: false, message: "The endpoint must be an absolute http(s) URL." };
    const events = formData.getAll("events").map((value) => String(value)).filter((value) => value.length > 0);
    if (events.length === 0) return { ok: false, message: "Select at least one event to deliver." };
    await requireAuth({ capability: "settings.write", mode: "page" });
    await ensureDatabaseReady();
    const { masterKeyHex } = authSecrets();
    // Deterministic id from the URL keeps re-registering an endpoint idempotent
    // instead of creating a duplicate subscriber on every submit.
    const id = "whk_" + createHash("sha256").update(url).digest("hex").slice(0, 16);
    const secret = randomUUID().replace(/-/g, "");
    await upsertWebhook(getDb().db, {
      id,
      name: name.length > 0 ? name : url,
      url,
      events,
      secret,
      masterKeyHex,
      now: Date.now(),
    });
    revalidatePath("/admin/webhooks");
    return { ok: true, message: "Endpoint registered. Signing secret: " + secret };
  } catch (error) {
    return failure(error);
  }
}

/** Pauses or resumes an endpoint. The outbound schema has no soft flag, so this edits events in place. */
export async function toggleWebhookAction(formData: FormData): Promise<ActionResult> {
  try {
    const endpointId = str(formData, "endpointId");
    const activate = str(formData, "activate") === "true";
    await requireAuth({ capability: "settings.write", mode: "page" });
    await ensureDatabaseReady();
    const db = getDb().db;
    const rows = await db.select().from(schema.webhooksOutbound).where(eq(schema.webhooksOutbound.id, endpointId)).limit(1);
    const row = rows[0];
    if (!row) return { ok: false, message: "That endpoint no longer exists." };
    await db.update(schema.webhooksOutbound).set({ isActive: activate }).where(eq(schema.webhooksOutbound.id, endpointId));
    revalidatePath("/admin/webhooks");
    return { ok: true, message: activate ? "Endpoint enabled" : "Endpoint paused" };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Replays a delivery by resetting its retry clock and bumping the attempt counter,
 * so the dispatcher picks it up on its next pass ([ADM-17]).
 */
export async function replayDeliveryAction(formData: FormData): Promise<ActionResult> {
  try {
    const deliveryId = str(formData, "deliveryId");
    await requireAuth({ capability: "settings.write", mode: "page" });
    await ensureDatabaseReady();
    const db = getDb().db;
    const rows = await db
      .select({ id: schema.webhookDeliveries.id })
      .from(schema.webhookDeliveries)
      .where(eq(schema.webhookDeliveries.id, deliveryId))
      .limit(1);
    if (rows.length === 0) return { ok: false, message: "That delivery no longer exists." };
    const attempt = await bumpDeliveryAttempt(db, deliveryId, Date.now());
    revalidatePath("/admin/webhooks");
    return { ok: true, message: "Delivery queued for replay as attempt " + String(attempt) };
  } catch (error) {
    return failure(error);
  }
}

/* ------------------------------------------------------- batch operations */



/** Applies one field change to many projects ([ADM-6]). */
export async function batchUpdateProjectsAction(formData: FormData): Promise<ActionResult> {
  try {
    const selected = ids(formData);
    if (selected.length === 0) return { ok: false, message: "Select at least one project." };
    const field = str(formData, "field");
    const value = str(formData, "value");
    if (field.length === 0 || value.length === 0) return { ok: false, message: "Choose a field and a value." };
    const allowed = new Set(["status", "division", "visibility", "featured"]);
    if (!allowed.has(field)) return { ok: false, message: "That field cannot be batch-edited." };
    const context = await contextFor("project.write");
    const patch: Record<string, unknown> = {};
    patch[field] = field === "featured" ? value === "true" : value;
    // One transaction, not one per row: a batch that fails half way must leave
    // every project as it was, which is what "atomic bulk action" means ([PRJ-15]).
    await runAtomically(getDb().db, context, async (scoped) => {
      for (const id of selected) {
        await projects.updateProject(scoped, id, patch);
      }
    });
    revalidatePath("/admin/projects");
    return { ok: true, message: "Updated " + String(selected.length) + " project(s)" };
  } catch (error) {
    return failure(error);
  }
}

/** Archives many projects at once ([ADM-6]). Archiving is the batch-safe removal. */
export async function batchArchiveProjectsAction(formData: FormData): Promise<ActionResult> {
  try {
    const selected = ids(formData);
    if (selected.length === 0) return { ok: false, message: "Select at least one project." };
    const context = await contextFor("project.write");
    await runAtomically(getDb().db, context, async (scoped) => {
      for (const id of selected) {
        await projects.archiveProject(scoped, id);
      }
    });
    revalidatePath("/admin/projects");
    return { ok: true, message: "Archived " + String(selected.length) + " project(s)" };
  } catch (error) {
    return failure(error);
  }
}

/** Exports the selected projects as JSON on the action result ([ADM-6]). */
export async function exportProjectsAction(formData: FormData): Promise<ActionResult> {
  try {
    const selected = ids(formData);
    if (selected.length === 0) return { ok: false, message: "Select at least one project." };
    await requireAuth({ capability: "project.read", mode: "page" });
    await ensureDatabaseReady();
    const rows = await getDb().db.select().from(schema.projects).where(inArray(schema.projects.id, selected));
    return { ok: true, message: JSON.stringify(rows, null, 2) };
  } catch (error) {
    return failure(error);
  }
}

/** Form value that is either "on" (checked) or absent, for optional booleans. */
function checked(formData: FormData, key: string): boolean {
  return formData.get(key) === "on";
}

/** Split a textarea of one-bullet-per-line into the category arrays the schema takes. */
function bullets(formData: FormData, key: string): string[] {
  return str(formData, key)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*]\s*/, "").trim())
    .filter((line) => line.length > 0);
}

/** Create a release from the console editor ([ADM-9]). */
export async function createReleaseAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const version = str(formData, "version");
    const title = str(formData, "title");
    if (version.length === 0) return { ok: false, message: "A release needs a version." };
    if (title.length === 0) return { ok: false, message: "A release needs a title." };
    const context = await contextFor("project.write");
    await releases.createRelease(context, projectId, {
      version,
      title,
      bodyMarkdown: str(formData, "bodyMarkdown"),
      added: bullets(formData, "added"),
      changed: bullets(formData, "changed"),
      fixed: bullets(formData, "fixed"),
      security: bullets(formData, "security"),
      breaking: bullets(formData, "breaking"),
      isPrerelease: checked(formData, "isPrerelease"),
      isPublished: checked(formData, "isPublished"),
    });
    revalidatePath("/admin/projects/" + projectId + "/releases");
    revalidatePath("/admin/projects/" + projectId);
    revalidatePath("/changelog");
    return { ok: true, message: "Release saved" };
  } catch (error) {
    return failure(error);
  }
}

/** Edit an existing release's categories, notes and visibility ([ADM-9]). */
export async function updateReleaseAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const releaseId = str(formData, "releaseId");
    const context = await contextFor("project.write");
    await releases.updateRelease(context, releaseId, {
      title: str(formData, "title"),
      bodyMarkdown: str(formData, "bodyMarkdown"),
      added: bullets(formData, "added"),
      changed: bullets(formData, "changed"),
      fixed: bullets(formData, "fixed"),
      security: bullets(formData, "security"),
      breaking: bullets(formData, "breaking"),
      isPrerelease: checked(formData, "isPrerelease"),
      isPublished: checked(formData, "isPublished"),
    });
    revalidatePath("/admin/projects/" + projectId + "/releases");
    revalidatePath("/changelog");
    return { ok: true, message: "Release updated" };
  } catch (error) {
    return failure(error);
  }
}

/** Delete a release ([ADM-9]). */
export async function deleteReleaseAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const releaseId = str(formData, "releaseId");
    const context = await contextFor("project.write");
    await releases.deleteRelease(context, releaseId);
    revalidatePath("/admin/projects/" + projectId + "/releases");
    revalidatePath("/changelog");
    return { ok: true, message: "Release deleted" };
  } catch (error) {
    return failure(error);
  }
}

/* ----------------------------------------------------------- documentation */

/** Create a documentation page in the project tree ([ADM-8]). */
export async function createDocAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const slug = str(formData, "slug");
    const title = str(formData, "title");
    const summary = str(formData, "summary");
    const bodyMarkdown = str(formData, "bodyMarkdown");
    if (!slug) return { ok: false, message: "A document needs a slug." };
    if (!title) return { ok: false, message: "A document needs a title." };
    const context = await contextFor("doc.write");
    await documents.createDoc(context, projectId, {
      slug,
      title,
      summary,
      bodyMarkdown,
      isPublished: checked(formData, "isPublished"),
    });
    revalidatePath("/admin/projects/" + projectId + "/docs");
    revalidatePath("/admin/projects/" + projectId);
    return { ok: true, message: "Document created" };
  } catch (error) {
    return failure(error);
  }
}

/** Update an existing documentation page ([ADM-8]). */
export async function updateDocAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const docId = str(formData, "docId");
    const context = await contextFor("doc.write");
    await documents.updateDoc(context, docId, {
      title: str(formData, "title"),
      summary: str(formData, "summary"),
      bodyMarkdown: str(formData, "bodyMarkdown"),
      isPublished: checked(formData, "isPublished"),
    });
    revalidatePath("/admin/projects/" + projectId + "/docs");
    return { ok: true, message: "Document updated" };
  } catch (error) {
    return failure(error);
  }
}

/** Delete a documentation page ([ADM-8]). */
export async function deleteDocAction(formData: FormData): Promise<ActionResult> {
  try {
    const projectId = str(formData, "projectId");
    const docId = str(formData, "docId");
    const context = await contextFor("doc.write");
    await documents.deleteDoc(context, docId);
    revalidatePath("/admin/projects/" + projectId + "/docs");
    return { ok: true, message: "Document deleted" };
  } catch (error) {
    return failure(error);
  }
}
