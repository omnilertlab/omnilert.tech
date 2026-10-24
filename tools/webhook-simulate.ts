#!/usr/bin/env tsx
/**
 * tools/webhook-simulate.ts - sign and send a webhook the way the real hook does
 * (`pnpm webhook:simulate`) ([WHK-4]).
 *
 * Prints the exact headers a provider would send, so a developer can replay the
 * request with curl, and with `--send` posts it to a running server. The delivery
 * id is fresh each run (pass --deliveries=N to prove replay rejection).
 *
 *   pnpm webhook:simulate --kind=github --secret=... --send --url=http://localhost:3000
 *   pnpm webhook:simulate --kind=deploy --secret=... --send
 */
import process from 'node:process';
import { createHmac, randomBytes } from 'node:crypto';

export type SimulatedKind = 'github' | 'deploy';

export interface SimulatedRequest {
  readonly kind: SimulatedKind;
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: string;
}

function flag(name: string): string | null {
  const prefix = '--' + name + '=';
  const match = process.argv.find((entry) => entry.startsWith(prefix));
  return match ? match.slice(prefix.length) : null;
}

function has(name: string): boolean {
  return process.argv.includes('--' + name);
}

export function signGithub(secret: string, body: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(body, 'utf8').digest('hex');
}

/** Builds a signed request without sending it; exported so tests can reuse it. */
export function buildSimulatedRequest(options: {
  kind: SimulatedKind;
  secret: string;
  url: string;
  deliveryId?: string;
  now?: number;
  event?: string;
}): SimulatedRequest {
  const deliveryId = options.deliveryId ?? randomBytes(8).toString('hex');
  if (options.kind === 'github') {
    const body = JSON.stringify({
      action: 'published',
      repository: { full_name: 'atelier-foundry/foundry', name: 'foundry', owner: { login: 'atelier-foundry' }, stargazers_count: 42 },
      release: { tag_name: 'v1.2.0', name: 'v1.2.0', draft: false, prerelease: false },
    });
    return {
      kind: 'github',
      url: options.url + '/api/webhooks/github',
      headers: {
        'content-type': 'application/json',
        'x-github-delivery': deliveryId,
        'x-github-event': options.event ?? 'release',
        'x-hub-signature-256': signGithub(options.secret, body),
      },
      body,
    };
  }
  const now = options.now ?? Date.now();
  const timestampSeconds = Math.floor(now / 1000);
  const body = JSON.stringify({ event: 'deploy', environment: 'production', commit: 'abcdef1', at: new Date(now).toISOString() });
  const signature = createHmac('sha256', options.secret).update(String(timestampSeconds) + '.' + body, 'utf8').digest('hex');
  return {
    kind: 'deploy',
    url: options.url + '/api/webhooks/deploy',
    headers: {
      'content-type': 'application/json',
      'x-foundry-delivery': deliveryId,
      'x-foundry-timestamp': String(timestampSeconds),
      'x-foundry-signature': 'sha256=' + signature,
    },
    body,
  };
}

async function main(): Promise<void> {
  const kind = (flag('kind') ?? 'github') as SimulatedKind;
  if (kind !== 'github' && kind !== 'deploy') {
    console.error('webhook:simulate FAIL - --kind must be github or deploy');
    process.exit(2);
  }
  const secret = flag('secret') ?? process.env.GITHUB_WEBHOOK_SECRET ?? process.env.DEPLOY_WEBHOOK_SECRET ?? '';
  if (secret.length < 16) {
    console.error('webhook:simulate FAIL - pass --secret=<at least 16 characters>');
    process.exit(2);
  }
  const url = flag('url') ?? 'http://localhost:3000';
  const count = Math.max(1, Number(flag('deliveries') ?? '1'));
  const request = buildSimulatedRequest({ kind, secret, url, ...(flag('delivery') === null ? {} : { deliveryId: flag('delivery') as string }) });
  console.log('webhook:simulate ' + kind + ' -> ' + request.url);
  console.log('deliveries: ' + String(count) + (count > 1 ? ' (the same delivery id twice proves replay rejection)' : ''));
  for (let index = 0; index < count; index += 1) {
    console.log('\n# attempt ' + String(index + 1));
    for (const [name, value] of Object.entries(request.headers)) console.log(name + ': ' + value);
    console.log('\n' + request.body);
    if (has('send')) {
      const response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body });
      const text = await response.text();
      console.log('\n-> ' + String(response.status) + ' ' + text);
    }
  }
  console.log('\n# curl equivalent:\ncurl -X POST ' + request.url + ' ' + Object.entries(request.headers).map(([name, value]) => "-H '" + name + ': ' + value + "'").join(' ') + " --data '" + request.body + "'");
}

main().catch((error: unknown) => {
  console.error('webhook:simulate FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
