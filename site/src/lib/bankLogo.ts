import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { asset } from './paths';

/** Commercial Bank's logo, if one has been added as site/public/icons/bank-logo.(svg|png|jpg|webp). */
export function bankLogoUrl(): string | undefined {
  try {
    const f = readdirSync(join(process.cwd(), 'public/icons')).find((n) =>
      /^bank-logo\.(svg|png|jpe?g|webp)$/i.test(n),
    );
    return f ? asset(`/icons/${f}`) : undefined;
  } catch {
    return undefined; // no icons folder
  }
}
