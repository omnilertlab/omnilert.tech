import 'server-only';
import type { RawConfig } from '@/lib/config';

/**
 * Dev quick-login policy ([SEC-2], [CFG-7]).
 *
 * Brief 5: the quick-login is available when `NODE_ENV !== 'production'` OR
 * `ALLOW_DEV_AUTO_LOGIN === 'true'`. We keep the OR's second half strictly
 * stronger than the brief: a production process never allows auto-login, so
 * there is no environment variable that can open it in production (AD-40).
 *
 * Outside production the default is therefore OPEN - a fresh clone with no
 * environment at all must be able to sign in - and `ALLOW_DEV_AUTO_LOGIN='false'`
 * is the only value that closes it.
 */
export function isDevAutoLoginAllowed(raw: Pick<RawConfig, 'NODE_ENV'> & { readonly ALLOW_DEV_AUTO_LOGIN?: string | boolean | undefined }): boolean {
  if (raw.NODE_ENV === 'production') return false;
  const flag = raw.ALLOW_DEV_AUTO_LOGIN;
  if (typeof flag === 'boolean') return flag;
  if (typeof flag === 'string' && flag.trim().toLowerCase() === 'false') return false;
  return true;
}