import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readAsarFile, readAsarJson, writeAsar } from './asar.ts';

export const MARKER = 'refract.json';
const PAYLOAD_FILES = ['main.js', 'preload.js', 'renderer.js'] as const;

export interface InstallOptions {
	resourcesDir: string;
	dataDir: string;
	payloadDir: string;
}

export type Status = 'not-installed' | 'installed' | 'payload-missing' | 'broken';

interface FluxerPackageJson {
	name: string;
	version: string;
	main: string;
	[key: string]: unknown;
}

interface Marker {
	refract: true;
	fluxerVersion: string;
	installedAt: string;
}

function paths(resourcesDir: string) {
	return {
		asar: join(resourcesDir, 'app.asar'),
		unpacked: join(resourcesDir, 'app.asar.unpacked'),
		original: join(resourcesDir, '_app.asar'),
		originalUnpacked: join(resourcesDir, '_app.asar.unpacked'),
		legacyAppDir: join(resourcesDir, 'app'),
	};
}

export function readMarker(asarPath: string): Marker | null {
	try {
		const marker = readAsarJson(asarPath, MARKER) as Partial<Marker>;
		return marker.refract === true && typeof marker.fluxerVersion === 'string' ? (marker as Marker) : null;
	} catch {
		return null;
	}
}

function readFluxerPackage(asarPath: string): FluxerPackageJson {
	const pkg = readAsarJson(asarPath, 'package.json') as Partial<FluxerPackageJson>;
	if (typeof pkg.name !== 'string' || typeof pkg.main !== 'string' || typeof pkg.version !== 'string') {
		throw new Error(`${asarPath} does not look like Fluxer`);
	}
	return pkg as FluxerPackageJson;
}

// Electron 44 loads resources/app.asar first, so Refract takes its place and boots the real one
// from _app.asar. Fluxer finds its unpacked files by swapping ".asar/" for ".asar.unpacked/",
// which keeps working with the _app prefix. Fluxer's package.json says "type": "module",
// hence the .cjs stub and the dynamic import of its entry point.
export const STUB_FILE = 'index.cjs';

export function stubSource(payloadMain: string, fluxerMain: string): string {
	return `'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { app } = require('electron');

const payload = ${JSON.stringify(payloadMain)};
const log = (message) => {
	try {
		fs.appendFileSync(path.join(path.dirname(payload), '..', 'refract.log'), '[' + new Date().toISOString() + '] [stub] ' + message + '\\n');
	} catch {}
};

log('starting');
try {
	if (fs.existsSync(payload)) require(payload);
	else log('payload missing at ' + payload + ', starting Fluxer without it');
} catch (error) {
	log('payload failed, starting Fluxer without it: ' + (error && error.stack || error));
}

const asar = path.join(process.resourcesPath, '_app.asar');
const entry = path.join(asar, ${JSON.stringify(fluxerMain)});
app.setAppPath(asar);
import(pathToFileURL(entry).href).catch((error) => {
	log('Fluxer failed to start: ' + (error && error.stack || error));
	throw error;
});
`;
}

export function status({ resourcesDir, dataDir }: Omit<InstallOptions, 'payloadDir'>): Status {
	const p = paths(resourcesDir);
	const ours = readMarker(p.asar) !== null;
	if (!ours) return existsSync(p.original) ? 'broken' : 'not-installed';
	if (!existsSync(p.original)) return 'broken';
	const complete = PAYLOAD_FILES.every((file) => existsSync(join(dataDir, 'desktop', file)));
	return complete ? 'installed' : 'payload-missing';
}

function friendly(error: unknown): Error {
	const code = (error as NodeJS.ErrnoException).code;
	if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
		return new Error('Fluxer is using its files. Quit it completely (tray icon > Quit) and try again.');
	}
	return error instanceof Error ? error : new Error(String(error));
}

export function install({ resourcesDir, dataDir, payloadDir }: InstallOptions): void {
	const p = paths(resourcesDir);
	for (const file of PAYLOAD_FILES) {
		if (!existsSync(join(payloadDir, file))) throw new Error(`Build output missing: ${join(payloadDir, file)}. Run "pnpm build".`);
	}

	const state = status({ resourcesDir, dataDir });
	if (state === 'broken') {
		throw new Error(`${resourcesDir} is in an unexpected state (app.asar and _app.asar do not match). Reinstall Fluxer, then run install again.`);
	}
	const alreadyInstalled = state === 'installed' || state === 'payload-missing';
	if (!alreadyInstalled && !existsSync(p.asar)) throw new Error(`No app.asar in ${resourcesDir}`);

	const fluxer = readFluxerPackage(alreadyInstalled ? p.original : p.asar);
	const desktopDir = join(dataDir, 'desktop');
	mkdirSync(desktopDir, { recursive: true });
	mkdirSync(join(dataDir, 'plugins'), { recursive: true });
	for (const file of PAYLOAD_FILES) copyFileSync(join(payloadDir, file), join(desktopDir, file));

	const stubCode = stubSource(join(desktopDir, 'main.js'), fluxer.main);
	if (alreadyInstalled && currentStub(p.asar) === stubCode) {
		removeLegacyInstall(p.legacyAppDir);
		return;
	}

	const marker: Marker = { refract: true, fluxerVersion: fluxer.version, installedAt: new Date().toISOString() };
	const stub = writeAsar({
		'package.json': JSON.stringify({ ...fluxer, main: STUB_FILE }, null, 2),
		[STUB_FILE]: stubCode,
		[MARKER]: JSON.stringify(marker),
	});

	const temp = `${p.asar}.refract-tmp`;
	writeFileSync(temp, stub);

	const undo: Array<() => void> = [];
	try {
		if (!alreadyInstalled) {
			renameSync(p.asar, p.original);
			undo.push(() => renameSync(p.original, p.asar));
			if (existsSync(p.unpacked)) {
				renameSync(p.unpacked, p.originalUnpacked);
				undo.push(() => renameSync(p.originalUnpacked, p.unpacked));
			}
		}
		renameSync(temp, p.asar);
	} catch (error) {
		rmSync(temp, { force: true });
		for (const step of undo.reverse()) step();
		throw friendly(error);
	}

	removeLegacyInstall(p.legacyAppDir);
}

function currentStub(asarPath: string): string | null {
	try {
		return readAsarFile(asarPath, STUB_FILE).toString('utf8');
	} catch {
		return null;
	}
}

// Versions before 0.1.1 dropped a resources/app folder, which Electron 44 ignores.
function removeLegacyInstall(appDir: string): void {
	if (existsSync(join(appDir, '.refract'))) rmSync(appDir, { recursive: true, force: true });
}

export function uninstall({ resourcesDir }: Pick<InstallOptions, 'resourcesDir'>): boolean {
	const p = paths(resourcesDir);
	const hadLegacy = existsSync(join(p.legacyAppDir, '.refract'));
	removeLegacyInstall(p.legacyAppDir);

	if (!readMarker(p.asar)) return hadLegacy;
	if (!existsSync(p.original)) throw new Error(`_app.asar is missing in ${resourcesDir}, reinstall Fluxer to repair it.`);

	const backup = `${p.asar}.refract-old`;
	const undo: Array<() => void> = [];
	try {
		renameSync(p.asar, backup);
		undo.push(() => renameSync(backup, p.asar));
		renameSync(p.original, p.asar);
		undo.push(() => renameSync(p.asar, p.original));
		if (existsSync(p.originalUnpacked)) renameSync(p.originalUnpacked, p.unpacked);
	} catch (error) {
		for (const step of undo.reverse()) step();
		throw friendly(error);
	}
	rmSync(backup, { force: true });
	return true;
}

export function installedFluxerVersion(resourcesDir: string): string | null {
	return readMarker(paths(resourcesDir).asar)?.fluxerVersion ?? null;
}
