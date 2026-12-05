import { existsSync } from 'node:fs';
import path from 'node:path';
import { planImageName } from './planImageName.ts';

export function planAssetRoot() {
  return path.join(process.cwd(), process.env.NODE_ENV === 'production' ? 'dist' : 'public', 'assets/plans');
}

const originalNames = new Map([
  ['/chokjin3/배치도.webp', '/chokjin3/site-plan.webp'],
  ['/chokjin3_master_layout.webp', '/chokjin3/site-plan.webp'],
  ...['98d-1', '98d-2', '98t-1', '98t-2'].map(name =>
    [`/chokjin3/${name}층.webp`, `/chokjin3/${name}.webp`] as const),
]);

/** Resolve current and historical plan URLs, including paths stored in Firestore. */
export function resolvePlanAsset(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const webp = planImageName(decoded);
  const canonical = originalNames.get(webp) ?? webp;
  if (!/^\/[A-Za-z0-9]+\/[a-z0-9-]+\.webp$/.test(canonical)) return null;
  return existsSync(path.join(root, canonical)) ? canonical : null;
}
