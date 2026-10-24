import type { Metadata } from "next";
import fs from "node:fs/promises";
import path from "node:path";
import type { StoredMail } from "@/lib/email/local-mailbox";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading, EmptyState } from "@/components/ui";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dev mailbox" };

async function readMailbox(limit: number): Promise<StoredMail[]> {
  const directory = path.join(process.cwd(), ".data", "mailbox");
  let names: string[];
  try {
    names = await fs.readdir(directory);
  } catch {
    return [];
  }
  const jsonFiles = names.filter((name) => name.endsWith(".json")).sort().reverse().slice(0, limit);
  const messages: StoredMail[] = [];
  for (const name of jsonFiles) {
    try {
      const raw = await fs.readFile(path.join(directory, name), "utf8");
      messages.push(JSON.parse(raw) as StoredMail);
    } catch {
      continue;
    }
  }
  return messages.sort((left, right) => right.sentAt - left.sentAt);
}

export default async function DevMailboxPage() {
  await requireAuth({ capability: "settings.write" });
  const messages = await readMailbox(50);

  return (
    <div className="max-w-4xl">
      <SectionHeading level={1} eyebrow="Local development" title="Dev mailbox" description="Zero-env email driver output: every magic link and notification the app would have sent." />
      {messages.length === 0 ? (
        <EmptyState title="Mailbox empty" description="Request a magic link from /admin/login and it will appear here." />
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line text-sm">
          {messages.map((message) => (
            <li key={message.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-ink">{message.subject}</p>
                <span className="text-xs text-muted">{formatRelativeTime(new Date(message.sentAt))}</span>
              </div>
              <p className="mt-1 text-xs text-muted">To {message.to}</p>
              <pre className="mt-2 max-h-56 overflow-auto rounded bg-surface p-3 font-mono text-2xs text-muted">{message.text}</pre>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
