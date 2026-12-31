// Gathers the files the in-app updater downloads into dist/release/, with their SHA-256 sums.
// Run after `pnpm build`.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CHECKSUMS_ASSET, CORE_ASSETS } from '../packages/desktop/src/updater.ts';
import { privatePluginNames } from './plugins.ts';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const out = join(dist, 'release');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const [asset, file] of Object.entries(CORE_ASSETS)) {
	const source = join(dist, 'desktop', file);
	if (!existsSync(source)) throw new Error(`Missing ${source}, run "pnpm build" first.`);
	copyFileSync(source, join(out, asset));
}
const unpublished = new Set(privatePluginNames().map((name) => `${name}.js`));
for (const name of readdirSync(join(dist, 'plugins')).filter((name) => name.endsWith('.js') && !unpublished.has(name))) {
	copyFileSync(join(dist, 'plugins', name), join(out, name));
}

const sums = readdirSync(out)
	.sort()
	.map((name) => `${createHash('sha256').update(readFileSync(join(out, name))).digest('hex')}  ${name}`);
writeFileSync(join(out, CHECKSUMS_ASSET), `${sums.join('\n')}\n`);
console.log(`Release assets in ${out}:\n${sums.join('\n')}`);
