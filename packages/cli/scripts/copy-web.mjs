// Copy the built Vue page into the published package so the CLI can serve it.
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../../web/dist', import.meta.url));
const to = fileURLToPath(new URL('../dist/web', import.meta.url));
if (!existsSync(from)) throw new Error(`Build the web package first: ${from} is missing`);
cpSync(from, to, { recursive: true });

// npm ships the package's own README and LICENSE: use the repository's.
for (const file of ['README.md', 'LICENSE']) {
  cpSync(
    fileURLToPath(new URL(`../../../${file}`, import.meta.url)),
    fileURLToPath(new URL(`../${file}`, import.meta.url)),
  );
}
