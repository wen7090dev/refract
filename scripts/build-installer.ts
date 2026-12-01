// Builds a single-file installer (Node SEA) that embeds the desktop payload.
// Run `pnpm build` first. Output: dist/installer/Refract-Installer(.exe)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { inject } from 'postject';

const root = resolve(import.meta.dirname, '..');
const desktopDist = join(root, 'dist', 'desktop');
const out = join(root, 'dist', 'installer');
const isWindows = process.platform === 'win32';
const exe = join(out, isWindows ? 'Refract-Installer.exe' : 'refract-installer');
const SEA_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

for (const file of ['main.js', 'preload.js', 'renderer.js']) {
	if (!existsSync(join(desktopDist, file))) throw new Error(`Missing ${file}, run "pnpm build" first.`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
	entryPoints: [join(root, 'packages/desktop/src/installerApp.ts')],
	outfile: join(out, 'installer.cjs'),
	bundle: true,
	format: 'cjs',
	platform: 'node',
	target: 'node24',
	minify: true,
	legalComments: 'none',
	logLevel: 'warning',
});

const config = {
	main: join(out, 'installer.cjs'),
	output: join(out, 'sea-prep.blob'),
	disableExperimentalSEAWarning: true,
	useCodeCache: false,
	useSnapshot: false,
	assets: {
		'main.js': join(desktopDist, 'main.js'),
		'preload.js': join(desktopDist, 'preload.js'),
		'renderer.js': join(desktopDist, 'renderer.js'),
	},
};
writeFileSync(join(out, 'sea-config.json'), JSON.stringify(config, null, 2));

execFileSync(process.execPath, ['--experimental-sea-config', join(out, 'sea-config.json')], { stdio: 'inherit' });
copyFileSync(process.execPath, exe);

await inject(exe, 'NODE_SEA_BLOB', readFileSync(config.output), {
	sentinelFuse: SEA_FUSE,
	...(process.platform === 'darwin' ? { machoSegmentName: 'NODE_SEA' } : {}),
});

for (const file of ['installer.cjs', 'sea-prep.blob', 'sea-config.json']) rmSync(join(out, file));
console.log(`\nInstaller written to ${exe}`);
