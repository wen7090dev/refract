// Builds a single-file installer (Node SEA) that embeds the desktop payload.
// Run `pnpm build` first. Output: dist/installer/Refract-Installer(.exe)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { inject } from 'postject';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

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

if (isWindows) brand(exe);

for (const file of ['installer.cjs', 'sea-prep.blob', 'sea-config.json']) rmSync(join(out, file));
console.log(`\nInstaller written to ${exe}`);

// Swaps node.exe's icon and version info for Refract's. Runs after postject: LIEF rejects the relocations
// of a PE that resedit rewrote, while resedit keeps the NODE_SEA_BLOB resource as it is.
function brand(file: string): void {
	const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
	// node.exe is signed; the signature would be invalid after any edit anyway.
	const executable = NtExecutable.from(readFileSync(file), { ignoreCert: true });
	const resources = NtExecutableResource.from(executable);

	const icon = Data.IconFile.from(readFileSync(join(root, 'assets', 'icons', 'refract.ico')));
	for (const group of Resource.IconGroupEntry.fromEntries(resources.entries)) {
		Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icon.icons.map((item) => item.data));
	}

	const [info] = Resource.VersionInfo.fromEntries(resources.entries);
	if (info) {
		const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
		const lang = { lang: 1033, codepage: 1200 };
		for (const existing of info.getAllLanguagesForStringValues()) {
			for (const key of ['CompanyName', 'InternalName', 'LegalCopyright', 'Comments']) info.removeStringValue(existing, key);
		}
		info.setStringValues(lang, {
			ProductName: 'Refract',
			FileDescription: 'Refract Installer',
			OriginalFilename: 'Refract-Installer.exe',
			InternalName: 'Refract-Installer',
			ProductVersion: version,
			FileVersion: version,
			LegalCopyright: 'AGPL-3.0-or-later',
		});
		info.setFileVersion(major, minor, patch, 0, 1033);
		info.setProductVersion(major, minor, patch, 0, 1033);
		info.outputToResourceEntries(resources.entries);
	}

	resources.outputResource(executable);
	writeFileSync(file, Buffer.from(executable.generate()));
}
