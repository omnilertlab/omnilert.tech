import 'server-only';
import { problem } from '@/lib/api';

/**
 * Dry-run (`?dryRun=true`) support for machine writes ([AGT-10]).
 *
 * A dry run answers with the exact payload the real call would have produced -
 * the validated input, the resource id that would be minted, the audit and
 * revision writes that would follow - and writes NOTHING. The response is
 * marked three ways so a client cannot mistake it for a completed write:
 * status `200` (never `201`), header `X-Foundry-Dry-Run: true`, and
 * `dryRun: true` in the body.
 */

/** Header flagging a simulated response ([AGT-10]). */
export const DRY_RUN_HEADER = 'X-Foundry-Dry-Run';

/** True when the request asks for a simulation: `?dryRun=true` or `?dry_run=true`. */
export function isDryRun(request: Request): boolean {
  const params = new URL(request.url).searchParams;
  const raw = params.get('dryRun') ?? params.get('dry_run');
  return raw !== null && ['1', 'true', 'yes'].includes(raw.toLowerCase());
}

/** True when the request asks for human staging: `?propose=true` ([AGT-10]). */
export function isProposeRequested(request: Request): boolean {
  const params = new URL(request.url).searchParams;
  const raw = params.get('propose') ?? params.get('requireHumanApproval');
  return raw !== null && ['1', 'true', 'yes'].includes(raw.toLowerCase());
}

/**
 * The simulated response: 200, never cached, flagged in header and body.
 *
 * `effects` is the human-readable list of writes that were suppressed, so an
 * agent can log what it chose not to do.
 */
export function dryRunResponse(body: Record<string, unknown>, options: { requestId: string }): Response {
  return problem(200, 'dry_run', 'Dry run: nothing was written', {
    requestId: options.requestId,
    headers: { [DRY_RUN_HEADER]: 'true', 'Content-Type': 'application/json; charset=utf-8' },
    details: { dryRun: true, ...body },
  });
}
