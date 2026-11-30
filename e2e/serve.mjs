// Starts the production build with an empty, temporary data folder for the e2e tests.
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!existsSync('build/index.js')) {
	console.error('No production build. Run `pnpm build` first.');
	process.exit(1);
}
const dir = mkdtempSync(join(tmpdir(), 'plus2-e2e-'));
process.env.DATA_DIR = dir;
// small enough that the "file too large" import path can be tested
process.env.BODY_SIZE_LIMIT ??= '256K';
const cleanup = () => rmSync(dir, { recursive: true, force: true });
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));

await import(join(process.cwd(), 'build/index.js'));
