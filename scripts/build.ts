import { build, type BuildOptions } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { bundledPluginNames, bundledPluginPath } from './plugins.ts';

interface ExtensionManifest {
	content_scripts: Array<{ js: string[]; world?: string }>;
	icons: Record<string, string>;
	[key: string]: unknown;
}

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const dev = process.argv.includes('--dev');
const { version, repository } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string; repository: string };
const repo = repository.replace(/^github:/, '');
const defines = { __REFRACT_VERSION__: JSON.stringify(version), __REFRACT_REPO__: JSON.stringify(repo) };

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
	define: defines,
});

await build({
	...shared,
	entryPoints: [join(root, 'packages/desktop/src/main.ts')],
	outfile: join(dist, 'desktop', 'main.js'),
	format: 'cjs',
	platform: 'node',
	target: 'node22',
	external: ['electron'],
	define: defines,
});
// Built for the browser: Fluxer sandboxes its page, where a preload that needs a Node module does not load at all.
await build({
	...shared,
	entryPoints: [join(root, 'packages/desktop/src/preload.ts')],
	outfile: join(dist, 'desktop', 'preload.js'),
	format: 'cjs',
	platform: 'browser',
	target: 'chrome130',
	external: ['electron'],
});
copyFileSync(join(dist, 'renderer.js'), join(dist, 'desktop', 'renderer.js'));

// Plugins are separate files that register themselves once renderer.js has run.
const plugins = bundledPluginNames();
for (const name of plugins) {
	// Not minified: people open these files in the plugins folder to read or tweak them.
	await build({
		...shared,
		minify: false,
		banner: { js: `/*! Refract plugin "${name}" | AGPL-3.0-or-later | https://www.gnu.org/licenses/agpl-3.0.html */` },
		stdin: {
			contents: `import plugin from ${JSON.stringify(bundledPluginPath(name))};\nglobalThis.Refract?.plugins.register(plugin);\n`,
			resolveDir: root,
			loader: 'ts',
		},
		outfile: join(dist, 'plugins', `${name}.js`),
		format: 'iife',
		platform: 'browser',
		target: ['chrome111', 'firefox128', 'safari16.4'],
	});
}
cpSync(join(dist, 'plugins'), join(dist, 'desktop', 'plugins'), { recursive: true });

const extensionDir = join(dist, 'extension');
mkdirSync(extensionDir, { recursive: true });
const manifest = JSON.parse(readFileSync(join(root, 'packages/extension/manifest.json'), 'utf8')) as ExtensionManifest;
for (const script of manifest.content_scripts) {
	if (script.world === 'MAIN') script.js = ['renderer.js', ...plugins.map((name) => `plugins/${name}.js`)];
}
writeFileSync(join(extensionDir, 'manifest.json'), `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
copyFileSync(join(dist, 'renderer.js'), join(extensionDir, 'renderer.js'));
await build({
	...shared,
	entryPoints: [join(root, 'packages/extension/src/bridge.ts')],
	outfile: join(extensionDir, 'bridge.js'),
	format: 'iife',
	platform: 'browser',
	target: ['chrome111', 'firefox128'],
	define: defines,
});
cpSync(join(dist, 'plugins'), join(extensionDir, 'plugins'), { recursive: true });
mkdirSync(join(extensionDir, 'icons'), { recursive: true });
for (const file of new Set(Object.values(manifest.icons))) {
	copyFileSync(join(root, 'assets', file), join(extensionDir, file));
}
copyFileSync(join(root, 'LICENSE'), join(extensionDir, 'LICENSE'));

console.log(`\nRefract ${version} built into ${dist}`);
