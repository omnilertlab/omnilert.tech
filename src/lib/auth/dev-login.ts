import 'server-only';
import type { RawConfig } from '@/lib/config';

/**
 * Dev quick-login policy ([SEC-2], [CFG-7]).
 *
 * Pure predicate so the rule is testable and cannot drift: a production process
 * never allows auto-login, whatever the environment says. Outside production it
 * is allowed only when ALLOW_DEV_AUTO_LOGIN is explicitly 'true'.
 */
export function isDevAutoLoginAllowed(raw: Pick<RawConfig, 'NODE_ENV'> & { readonly ALLOW_DEV_AUTO_LOGIN?: string | boolean | undefined }): boolean {
  if (raw.NODE_ENV === 'production') return false;
  const flag = raw.ALLOW_DEV_AUTO_LOGIN;
  if (typeof flag === 'boolean') return flag;
  return (flag ?? 'false').toLowerCase() === 'true';
}
