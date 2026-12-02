"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { requireAuth } from "@/lib/auth/current";
import { createServiceContext, type ServiceContext } from "@/lib/services/context";
import * as projects from "@/lib/services/projects";
import * as settings from "@/lib/services/settings";
import { approveProposal, rejectProposal } from "@/lib/services/proposals";
import { beginTotpEnrolment, confirmTotpEnrolment } from "@/lib/auth/service";
import { createApiToken, revokeApiToken } from "@/lib/auth/tokens";
import { authSecrets } from "@/lib/auth/current";
import { requireSiteSettings } from "@/lib/services/settings";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getConfig } from "@/lib/config";
import { importGithubProject } from "@/lib/github/import";
import { syncProjectFromGithub } from "@/lib/github/sync";

export interface ActionResult {
  readonly ok: boolean;
  readonly message: string;
  /** Optional destination the client should follow after a successful write. */
  readonly redirectTo?: string;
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

export async function createProjectAction(formData: FormData): Promise<ActionResult> {
  try {
    const context = await contextFor("project.write");
    const tags = String(formData.get("tags") ?? "")
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
    const row = await projects.createProject(context, {
      slug: String(formData.get("slug") ?? ""),
      name: String(formData.get("name") ?? ""),
      tagline: String(formData.get("tagline") ?? ""),
      summary: String(formData.get("summary") ?? ""),
      descriptionMarkdown: String(formData.get("descriptionMarkdown") ?? ""),
      divisionId: (formData.get("divisionId") || null) as string | null,
      status: String(formData.get("status") ?? "concept"),
      visibility: String(formData.get("visibility") ?? "private"),
      featured: formData.get("featured") === "on",
      tags,
    });
    revalidatePath("/admin/projects");
    // Land on the new record instead of leaving the operator on a filled-in form
    // with only a text message: the detail page is where the next step lives.
    return { ok: true, message: "Created " + row.name, redirectTo: "/admin/projects/" + row.id };
  } catch (error) {
    return failure(error);
  }
}

export async function importGithubProjectAction(formData: FormData): Promise<ActionResult> {
  try {
    const context = await contextFor("project.write");
    const row = await importGithubProject(context, {
      repoSlug: String(formData.get("repoSlug") ?? ""),
      divisionId: String(formData.get("divisionId") ?? "") || null,
      token: getConfig().raw.GITHUB_TOKEN ?? undefined,
    });
    revalidatePath("/admin/projects");
    return {
      ok: true,
      message: "Imported " + row.name + " as a private draft",
      redirectTo: "/admin/projects/" + row.id,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function syncGithubProjectAction(formData: FormData): Promise<ActionResult> {
  try {
    const context = await contextFor("project.write");
    const id = String(formData.get("id") ?? "");
    const result = await syncProjectFromGithub(context, {
      projectId: id,
      token: getConfig().raw.GITHUB_TOKEN ?? undefined,
    });
    revalidatePath("/admin/projects");
    revalidatePath("/admin/projects/" + id);
    return {
      ok: true,
      message: result.updated.length > 0
        ? "Synced " + result.updated.length + " fields from " + result.repo
        : "Repository is unchanged; locked fields were preserved",
    };
  } catch (error) {
    return failure(error);
  }
}

export async function updateProjectAction(formData: FormData): Promise<ActionResult> {
  try {
    const id = String(formData.get("id") ?? "");
    const context = await contextFor("project.write");
    const patch: Record<string, unknown> = {};
    for (const field of ["name", "tagline", "summary", "descriptionMarkdown", "status", "visibility", "pricingModel", "demoKind"] as const) {
      const value = formData.get(field);
      if (typeof value === "string" && value.length > 0) patch[field] = value;
    }
    if (formData.has("featured")) patch.featured = formData.get("featured") === "on";
    await projects.updateProject(context, id, patch);
    revalidatePath("/admin/projects/" + id);
    return { ok: true, message: "Saved" };
  } catch (error) {
    return failure(error);
  }
}

export async function setProjectStateAction(formData: FormData): Promise<ActionResult> {
  try {
    const id = String(formData.get("id") ?? "");
    const verb = String(formData.get("verb") ?? "");
    const context = await contextFor("project.publish");
    if (verb === "publish") await projects.publishProject(context, id);
    else if (verb === "unpublish") await projects.unpublishProject(context, id);
    else if (verb === "archive") await projects.archiveProject(context, id);
    else if (verb === "unarchive") await projects.unarchiveProject(context, id);
    else if (verb === "delete") await projects.softDeleteProject(context, id);
    else if (verb === "restore") await projects.restoreProject(context, id);
    else return { ok: false, message: "Unknown verb " + verb };
    revalidatePath("/admin/projects");
    revalidatePath("/admin/projects/" + id);
    return { ok: true, message: verb + " done" };
  } catch (error) {
    return failure(error);
  }
}

export async function reviewProposalAction(formData: FormData): Promise<ActionResult> {
  try {
    const id = String(formData.get("id") ?? "");
    const decision = String(formData.get("decision") ?? "");
    const note = String(formData.get("note") ?? "");
    const actor = await requireAuth({ capability: "proposal.review", mode: "page" });
    await ensureDatabaseReady();
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === "token" ? "api_token" : "user", id: actor.userId, label: actor.label },
    });
    const input = { proposalId: id, reviewerLabel: actor.label, reviewerRole: actor.role, note };
    if (decision === "approve") await approveProposal(context, input);
    else if (decision === "reject") await rejectProposal(context, input);
    else return { ok: false, message: "Unknown decision " + decision };
    revalidatePath("/admin/proposals");
    return { ok: true, message: decision + "d" };
  } catch (error) {
    return failure(error);
  }
}

export async function updateSettingsAction(formData: FormData): Promise<ActionResult> {
  try {
    const actor = await requireAuth({ capability: "settings.write", mode: "page" });
    await ensureDatabaseReady();
    const context = createServiceContext(getDb().db, {
      actor: { type: actor.kind === "token" ? "api_token" : "user", id: actor.userId, label: actor.label },
    });
    const patch: Record<string, unknown> = {};
    for (const field of ["studioName", "tagline", "heroHeadline", "heroSubheadline", "legalEntityName", "supportEmail", "primaryDomain", "policyVersion", "policyEffectiveDate", "founderName", "founderRole", "founderBio", "founderProfileUrl"] as const) {
      const value = formData.get(field);
      if (typeof value === "string" && value.length > 0) patch[field] = value;
    }
    const founderSameAs = formData.get("founderSameAs");
    if (typeof founderSameAs === "string") {
      patch.founderSameAsJson = JSON.stringify(
        founderSameAs.split(/\r?\n/).map((value) => value.trim()).filter((value) => value.length > 0),
      );
    }
    await settings.updateSiteSettings(context, patch);
    revalidatePath("/admin/settings");
    return { ok: true, message: "Settings saved" };
  } catch (error) {
    return failure(error);
  }
}

export interface CreateTokenState {
  readonly ok: boolean;
  readonly message: string;
  readonly token?: string;
}

export async function createTokenAction(formData: FormData): Promise<CreateTokenState> {
  try {
    const actor = await requireAuth({ capability: "token.manage", mode: "page" });
    if (!actor.userId) return { ok: false, message: "No user identity on this session" };
    await ensureDatabaseReady();
    const scopes = String(formData.get("scopes") ?? "")
      .split(",")
      .map((scope) => scope.trim())
      .filter((scope) => scope.length > 0);
    const allowed = String(formData.get("allowedProjectIds") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
    // A rate limit of 0 would lock the token out entirely; treat junk as the default.
    const parsedRate = Number(String(formData.get("rateLimitPerMinute") ?? "").trim());
    const rateLimit = Number.isInteger(parsedRate) && parsedRate > 0 && parsedRate <= 6000 ? parsedRate : 60;
    const issued = await createApiToken(
      getDb().db,
      authSecrets().sessionSecret,
      {
        userId: actor.userId,
        name: String(formData.get("name") ?? "").trim() || "Untitled token",
        scopes: scopes.length > 0 ? scopes : ["read"],
        allowedProjectIds: allowed,
        rateLimitPerMinute: rateLimit,
      },
    );
    revalidatePath("/admin/tokens");
    return { ok: true, message: "Token created. Copy it now; it cannot be shown again.", token: issued.token };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Token creation failed" };
  }
}

export async function revokeTokenAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireAuth({ capability: "token.manage", mode: "page" });
    await ensureDatabaseReady();
    const revoked = await revokeApiToken(getDb().db, String(formData.get("tokenId") ?? ""));
    revalidatePath("/admin/tokens");
    return revoked ? { ok: true, message: "Token revoked" } : { ok: false, message: "Token was already revoked or missing" };
  } catch (error) {
    return failure(error);
  }
}

export async function beginTotpAction(): Promise<ActionResult & { secret?: string; uri?: string; recoveryCodes?: readonly string[] }> {
  try {
    const actor = await requireAuth({ capability: "user.manage", mode: "page" });
    if (!actor.userId) return { ok: false, message: "No user identity on this session" };
    await ensureDatabaseReady();
    const db = getDb().db;
    const rows = await db.select().from(users).where(eq(users.id, actor.userId)).limit(1);
    const row = rows[0];
    if (!row) return { ok: false, message: "User not found" };
    const settings = await requireSiteSettings(db);
    const enrolment = await beginTotpEnrolment(db, { id: row.id, email: row.email }, authSecrets(), settings.studioName);
    revalidatePath("/admin/account");
    return { ok: true, message: "Enrolment started", secret: enrolment.secret, uri: enrolment.otpauthUri, recoveryCodes: enrolment.recoveryCodes };
  } catch (error) {
    return failure(error);
  }
}

export async function confirmTotpAction(formData: FormData): Promise<ActionResult> {
  try {
    const actor = await requireAuth({ capability: "user.manage", mode: "page" });
    if (!actor.userId) return { ok: false, message: "No user identity on this session" };
    await ensureDatabaseReady();
    const db = getDb().db;
    const rows = await db.select().from(users).where(eq(users.id, actor.userId)).limit(1);
    const row = rows[0];
    if (!row) return { ok: false, message: "User not found" };
    const ok = await confirmTotpEnrolment(db, row, authSecrets(), String(formData.get("code") ?? ""));
    revalidatePath("/admin/account");
    return ok ? { ok: true, message: "MFA enabled" } : { ok: false, message: "Code rejected" };
  } catch (error) {
    return failure(error);
  }
}

export async function signOutAction(): Promise<void> {
  redirect("/api/auth/logout");
}
