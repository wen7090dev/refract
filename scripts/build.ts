import { build, type BuildOptions } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const dev = process.argv.includes('--dev');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };

const banner = `/*! Refract ${version} | AGPL-3.0-or-later | https://www.gnu.org/licenses/agpl-3.0.html */`;

const shared: BuildOptions = {
	bundle: true,
	minify: !dev,
	sourcemap: dev ? 'inline' : false,
	legalComments: 'none',
	banner: { js: banner },
	logLevel: 'info',
};

rmSync(dist, { recursive: true, force: true });

await build({
	...shared,
	entryPoints: [join(root, 'packages/core/src/index.ts')],
	outfile: join(dist, 'renderer.js'),
	format: 'iife',
	platform: 'browser',
	target: ['chrome111', 'firefox128', 'safari16.4'],
	define: { __REFRACT_VERSION__: JSON.stringify(version) },
});

await build({
	...shared,
	entryPoints: {
		main: join(root, 'packages/desktop/src/main.ts'),
		preload: join(root, 'packages/desktop/src/preload.ts'),
	},
	outdir: join(dist, 'desktop'),
	format: 'cjs',
	platform: 'node',
	target: 'node22',
	external: ['electron'],
});
copyFileSync(join(dist, 'renderer.js'), join(dist, 'desktop', 'renderer.js'));

const extensionDir = join(dist, 'extension');
mkdirSync(extensionDir, { recursive: true });
const manifest = JSON.parse(readFileSync(join(root, 'packages/extension/manifest.json'), 'utf8')) as Record<string, unknown>;
writeFileSync(join(extensionDir, 'manifest.json'), `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
copyFileSync(join(dist, 'renderer.js'), join(extensionDir, 'renderer.js'));
copyFileSync(join(root, 'LICENSE'), join(extensionDir, 'LICENSE'));

console.log(`\nRefract ${version} built into ${dist}`);
