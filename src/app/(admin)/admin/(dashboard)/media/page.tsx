import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Media" };

export default async function MediaPage() {
  await requireAuth({ capability: "doc.write" });
  await ensureDatabaseReady();
  const assets = await getDb().db.select().from(schema.mediaAssets).orderBy(desc(schema.mediaAssets.createdAt)).limit(100);

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Assets" title="Media library" description="Uploads served through /api/media with strong validators and no directory traversal." />
      {assets.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No assets yet. Uploads land here once the media service is wired to the API route.</p>
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line text-sm">
          {assets.map((asset) => (
            <li key={asset.id} className="flex items-center justify-between gap-4 py-3">
              <span className="text-ink">{asset.filename}</span>
              <span className="text-muted">{asset.contentType} · {Math.round(asset.byteSize / 1024)} KB · {formatRelativeTime(new Date(asset.createdAt))}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
