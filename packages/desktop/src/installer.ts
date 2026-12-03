import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readAsarJson, writeAsar } from './asar.ts';

const MARKER = 'refract.json';
export const STUB_FILE = 'index.cjs';
export const STUB_ARCHIVE = 'stub.asar';
export const AUTO_REPAIR_SCRIPT = 'auto-repair.ps1';
const BUNDLED_RECORD = 'bundled-plugins.json';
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

function paths(resourcesDir: string) {
	return {
		asar: join(resourcesDir, 'app.asar'),
		unpacked: join(resourcesDir, 'app.asar.unpacked'),
		original: join(resourcesDir, '_app.asar'),
		originalUnpacked: join(resourcesDir, '_app.asar.unpacked'),
		legacyAppDir: join(resourcesDir, 'app'),
	};
}

function isRefractStub(asarPath: string): boolean {
	try {
		return (readAsarJson(asarPath, MARKER) as { refract?: unknown }).refract === true;
	} catch {
		return false;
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
// hence the .cjs stub and the dynamic import of its entry point. The stub reads Fluxer's version
// at startup so the same archive keeps working across Fluxer updates (see auto-repair.ps1).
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
	if (process.env.REFRACT_DISABLE === '1') log('REFRACT_DISABLE=1, starting Fluxer without Refract');
	else if (fs.existsSync(payload)) require(payload);
	else log('payload missing at ' + payload + ', starting Fluxer without it');
} catch (error) {
	log('payload failed, starting Fluxer without it: ' + (error && error.stack || error));
}

const asar = path.join(process.resourcesPath, '_app.asar');
try {
	const { version } = JSON.parse(fs.readFileSync(path.join(asar, 'package.json'), 'utf8'));
	if (typeof version === 'string') app.setVersion(version);
} catch {}

const entry = path.join(asar, ${JSON.stringify(fluxerMain)});
app.setAppPath(asar);
import(pathToFileURL(entry).href).catch((error) => {
	log('Fluxer failed to start: ' + (error && error.stack || error));
	throw error;
});
`;
}

// Runs hidden after Fluxer quits. A Fluxer update replaces the whole install folder and wipes the
// stub; this puts it back once Fluxer is closed again. Without an update it exits within a minute.
function autoRepairScript(): string {
	return `param(
	[Parameter(Mandatory)][string]$ResourcesDir,
	[Parameter(Mandatory)][string]$StubPath,
	[int]$PollSeconds = 5,
	[int]$IdleChecks = 12,
	[int]$MaxHours = 12
)
$ErrorActionPreference = 'Stop'
# Plain .NET calls only: depending on who starts it, Windows PowerShell may not be able to load
# its own modules (an inherited PSModulePath from PowerShell 7 breaks Get-FileHash, Start-Sleep...).
$installRoot = [IO.Path]::GetDirectoryName([IO.Path]::GetDirectoryName($ResourcesDir))
$logFile = [IO.Path]::Combine([IO.Path]::GetDirectoryName([IO.Path]::GetDirectoryName($StubPath)), 'refract.log')
function Write-RepairLog([string]$Message) {
	try { [IO.File]::AppendAllText($logFile, "[$([DateTime]::UtcNow.ToString('o'))] [auto-repair] $Message\`n") } catch {}
}
function Test-FluxerBusy {
	foreach ($name in 'Fluxer', 'Update') {
		foreach ($process in [Diagnostics.Process]::GetProcessesByName($name)) {
			try {
				if ($process.MainModule.FileName.StartsWith($installRoot, [StringComparison]::OrdinalIgnoreCase)) { return $true }
			} catch {}
		}
	}
	return $false
}
function Test-SameFile([string]$A, [string]$B) {
	return [Linq.Enumerable]::SequenceEqual([byte[]][IO.File]::ReadAllBytes($A), [byte[]][IO.File]::ReadAllBytes($B))
}

$asar = [IO.Path]::Combine($ResourcesDir, 'app.asar')
$original = [IO.Path]::Combine($ResourcesDir, '_app.asar')
$unpacked = [IO.Path]::Combine($ResourcesDir, 'app.asar.unpacked')
$originalUnpacked = [IO.Path]::Combine($ResourcesDir, '_app.asar.unpacked')
$idle = 0
$deadline = [DateTime]::Now.AddHours($MaxHours)
while ([DateTime]::Now -lt $deadline) {
	[Threading.Thread]::Sleep($PollSeconds * 1000)
	if (-not [IO.File]::Exists($StubPath)) { Write-RepairLog 'stub missing, Refract was uninstalled'; exit 0 }
	if (Test-FluxerBusy) { $idle = 0; continue }
	if (-not [IO.File]::Exists($asar)) { continue }

	if (Test-SameFile $asar $StubPath) {
		$idle++
		if ($idle -ge $IdleChecks) { exit 0 }
		continue
	}
	if ([IO.File]::Exists($original)) { Write-RepairLog 'app.asar changed but _app.asar is still there, leaving it alone'; exit 1 }

	try {
		[IO.File]::Move($asar, $original)
		if ([IO.Directory]::Exists($unpacked)) { [IO.Directory]::Move($unpacked, $originalUnpacked) }
		[IO.File]::Copy($StubPath, $asar)
		Write-RepairLog "re-installed after a Fluxer update in $ResourcesDir"
		exit 0
	} catch {
		Write-RepairLog "repair failed, run 'refract repair' by hand: $_"
		if ([IO.File]::Exists($original) -and -not [IO.File]::Exists($asar)) { [IO.File]::Move($original, $asar) }
		if ([IO.Directory]::Exists($originalUnpacked) -and -not [IO.Directory]::Exists($unpacked)) { [IO.Directory]::Move($originalUnpacked, $unpacked) }
		exit 1
	}
}
`;
}

export function status({ resourcesDir, dataDir }: Omit<InstallOptions, 'payloadDir'>): Status {
	const p = paths(resourcesDir);
	if (!isRefractStub(p.asar)) return existsSync(p.original) ? 'broken' : 'not-installed';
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

function sameBytes(a: string, b: string): boolean {
	try {
		return readFileSync(a).equals(readFileSync(b));
	} catch {
		return false;
	}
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
	for (const file of PAYLOAD_FILES) copyFileSync(join(payloadDir, file), join(desktopDir, file));
	installBundledPlugins(join(payloadDir, 'plugins'), dataDir);
	writeFileSync(join(desktopDir, AUTO_REPAIR_SCRIPT), autoRepairScript());

	const stubPath = join(desktopDir, STUB_ARCHIVE);
	writeFileSync(
		stubPath,
		writeAsar({
			'package.json': JSON.stringify({ ...fluxer, main: STUB_FILE }, null, 2),
			[STUB_FILE]: stubSource(join(desktopDir, 'main.js'), fluxer.main),
			[MARKER]: JSON.stringify({ refract: true }),
		}),
	);

	if (alreadyInstalled && sameBytes(p.asar, stubPath)) {
		removeLegacyInstall(p.legacyAppDir);
		return;
	}

	const temp = `${p.asar}.refract-tmp`;
	copyFileSync(stubPath, temp);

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

// The plugins shipped with Refract land in the same folder as the user's own, so they can be seen,
// edited or deleted there. A bundled plugin the user deleted stays deleted on the next install.
function installBundledPlugins(sourceDir: string, dataDir: string): void {
	const pluginsDir = join(dataDir, 'plugins');
	const recordPath = join(dataDir, BUNDLED_RECORD);
	mkdirSync(pluginsDir, { recursive: true });

	let known: string[] = [];
	try {
		const parsed: unknown = JSON.parse(readFileSync(recordPath, 'utf8'));
		if (Array.isArray(parsed)) known = parsed.filter((name): name is string => typeof name === 'string');
	} catch {
		known = [];
	}

	const shipped = existsSync(sourceDir) ? readdirSync(sourceDir).filter((name) => name.endsWith('.js')) : [];
	for (const name of shipped) {
		const target = join(pluginsDir, name);
		if (known.includes(name) && !existsSync(target)) continue;
		copyFileSync(join(sourceDir, name), target);
	}
	writeFileSync(recordPath, `${JSON.stringify([...new Set([...known, ...shipped])].sort(), null, 2)}\n`);
}

// Versions before 0.1.1 dropped a resources/app folder, which Electron 44 ignores.
function removeLegacyInstall(appDir: string): void {
	if (existsSync(join(appDir, '.refract'))) rmSync(appDir, { recursive: true, force: true });
}

export function uninstall({ resourcesDir, dataDir }: Pick<InstallOptions, 'resourcesDir' | 'dataDir'>): boolean {
	const p = paths(resourcesDir);
	const hadLegacy = existsSync(join(p.legacyAppDir, '.refract'));
	removeLegacyInstall(p.legacyAppDir);
	// Without the stub archive, a pending auto-repair stops instead of reinstalling.
	rmSync(join(dataDir, 'desktop', STUB_ARCHIVE), { force: true });

	if (!isRefractStub(p.asar)) return hadLegacy;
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

export function fluxerVersion(resourcesDir: string): string | null {
	const p = paths(resourcesDir);
	for (const candidate of [p.original, p.asar]) {
		try {
			if (!isRefractStub(candidate)) return readFluxerPackage(candidate).version;
		} catch {
			continue;
		}
	}
	return null;
}
