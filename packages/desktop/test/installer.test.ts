import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAsarFile, readAsarJson, writeAsar } from '../src/asar.ts';
import { AUTO_REPAIR_SCRIPT, fluxerVersion, install, status, STUB_ARCHIVE, STUB_FILE, stubSource, uninstall } from '../src/installer.ts';

let root: string;
let options: { resourcesDir: string; dataDir: string; payloadDir: string };
let originalAsar: Buffer;
const fluxerPackage = { name: 'fluxer_desktop', version: '2026.1129.1', main: 'dist/main/index.js', type: 'module' };

const file = (...parts: string[]): string => join(options.resourcesDir, ...parts);

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'refract-'));
	options = { resourcesDir: join(root, 'resources'), dataDir: join(root, 'data'), payloadDir: join(root, 'payload') };
	mkdirSync(join(options.resourcesDir, 'app.asar.unpacked', 'dist'), { recursive: true });
	mkdirSync(options.payloadDir);
	writeFileSync(file('app.asar.unpacked', 'dist', 'index.html'), '<html>');
	originalAsar = writeAsar({ 'package.json': JSON.stringify(fluxerPackage), 'dist/main/index.js': '"use strict";' });
	writeFileSync(file('app.asar'), originalAsar);
	for (const name of ['main.js', 'preload.js', 'renderer.js']) writeFileSync(join(options.payloadDir, name), `// ${name}`);
	mkdirSync(join(options.payloadDir, 'plugins'));
	for (const name of ['member-count.js', 'silent-typing.js']) writeFileSync(join(options.payloadDir, 'plugins', name), `// ${name} v1`);
});

const pluginFile = (name: string): string => join(options.dataDir, 'plugins', name);

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('asar', () => {
	it('reads a file back from an archive', () => {
		expect(readAsarJson(file('app.asar'), 'package.json')).toMatchObject({ name: 'fluxer_desktop' });
	});
});

describe('installer', () => {
	it('moves Fluxer aside and puts the Refract stub in its place', () => {
		install(options);

		expect(readFileSync(file('_app.asar'))).toEqual(originalAsar);
		expect(existsSync(file('_app.asar.unpacked', 'dist', 'index.html'))).toBe(true);
		expect(existsSync(file('app.asar.unpacked'))).toBe(false);

		expect(readAsarJson(file('app.asar'), 'package.json')).toEqual({ ...fluxerPackage, main: STUB_FILE });
		expect(readAsarFile(file('app.asar'), STUB_FILE).toString()).toContain("'_app.asar'");
		expect(existsSync(join(options.dataDir, 'desktop', 'renderer.js'))).toBe(true);
		expect(existsSync(join(options.dataDir, 'plugins'))).toBe(true);
		expect(status(options)).toBe('installed');
		expect(fluxerVersion(options.resourcesDir)).toBe('2026.1129.1');
		expect(readFileSync(file('app.asar'))).toEqual(readFileSync(join(options.dataDir, 'desktop', STUB_ARCHIVE)));
	});

	it('is idempotent, so repair is just install', () => {
		install(options);
		install(options);
		expect(readFileSync(file('_app.asar'))).toEqual(originalAsar);
		expect(status(options)).toBe('installed');
	});

	it('restores the exact original layout on uninstall', () => {
		install(options);
		expect(uninstall(options)).toBe(true);

		expect(readFileSync(file('app.asar'))).toEqual(originalAsar);
		expect(existsSync(file('app.asar.unpacked', 'dist', 'index.html'))).toBe(true);
		expect(existsSync(file('_app.asar'))).toBe(false);
		expect(existsSync(file('_app.asar.unpacked'))).toBe(false);
		expect(status(options)).toBe('not-installed');
		expect(uninstall(options)).toBe(false);
	});

	it('refuses to touch an inconsistent install', () => {
		writeFileSync(file('_app.asar'), originalAsar);
		expect(status(options)).toBe('broken');
		expect(() => install(options)).toThrow(/unexpected state/);
	});

	it('cleans up the folder left by the first, broken install method', () => {
		mkdirSync(file('app'));
		writeFileSync(file('app', '.refract'), '{}');
		install(options);
		expect(existsSync(file('app'))).toBe(false);
	});

	it('puts the bundled plugins in the plugins folder, next to the user ones', () => {
		mkdirSync(join(options.dataDir, 'plugins'), { recursive: true });
		writeFileSync(pluginFile('mine.js'), '// mine');
		install(options);
		expect(readFileSync(pluginFile('member-count.js'), 'utf8')).toBe('// member-count.js v1');
		expect(readFileSync(pluginFile('silent-typing.js'), 'utf8')).toBe('// silent-typing.js v1');
		expect(readFileSync(pluginFile('mine.js'), 'utf8')).toBe('// mine');
	});

	it('updates bundled plugins but never brings back one the user deleted', () => {
		install(options);
		rmSync(pluginFile('silent-typing.js'));
		writeFileSync(join(options.payloadDir, 'plugins', 'member-count.js'), '// member-count.js v2');
		writeFileSync(join(options.payloadDir, 'plugins', 'new-one.js'), '// new-one.js v1');

		install(options);
		expect(readFileSync(pluginFile('member-count.js'), 'utf8')).toBe('// member-count.js v2');
		expect(existsSync(pluginFile('silent-typing.js'))).toBe(false);
		expect(existsSync(pluginFile('new-one.js'))).toBe(true);
	});

	it('reports a missing payload', () => {
		install(options);
		rmSync(join(options.dataDir, 'desktop', 'preload.js'));
		expect(status(options)).toBe('payload-missing');
	});

	it('boots an ES module Fluxer entry after loading Refract', () => {
		const fakeAsar = join(root, 'boot', '_app.asar');
		mkdirSync(join(fakeAsar, 'dist', 'main'), { recursive: true });
		writeFileSync(join(fakeAsar, 'package.json'), JSON.stringify(fluxerPackage));
		writeFileSync(
			join(fakeAsar, 'dist', 'main', 'index.js'),
			`import { writeFileSync } from 'node:fs';
writeFileSync(process.env.TRACE, process.env.TRACE_SO_FAR + 'fluxer@' + process.env.TRACE_VERSION);`,
		);
		const payload = join(root, 'boot', 'payload', 'main.js');
		mkdirSync(join(root, 'boot', 'payload'));
		writeFileSync(payload, `process.env.TRACE_SO_FAR = 'refract,';`);
		const stub = join(root, 'boot', STUB_FILE);
		writeFileSync(stub, stubSource(payload, fluxerPackage.main));
		const fakeElectron = join(root, 'boot', 'electron-mock.cjs');
		writeFileSync(
			fakeElectron,
			`const Module = require('node:module');
const load = Module._load;
Module._load = function (request, ...rest) {
	if (request === 'electron') return { app: { setAppPath: () => {}, setVersion: (v) => { process.env.TRACE_VERSION = v; } } };
	return load.call(this, request, ...rest);
};
process.resourcesPath = ${JSON.stringify(join(root, 'boot'))};`,
		);

		const trace = join(root, 'boot', 'trace.txt');
		const result = spawnSync(process.execPath, ['--require', fakeElectron, stub], {
			env: { ...process.env, TRACE: trace },
			encoding: 'utf8',
		});
		expect(result.stderr).toBe('');
		expect(readFileSync(trace, 'utf8')).toBe('refract,fluxer@2026.1129.1');
	});
});

describe.runIf(process.platform === 'win32')('auto-repair script', () => {
	const runRepair = () =>
		spawnSync(
			'powershell.exe',
			[
				'-NoProfile',
				'-ExecutionPolicy',
				'Bypass',
				'-File',
				join(options.dataDir, 'desktop', AUTO_REPAIR_SCRIPT),
				'-ResourcesDir',
				options.resourcesDir,
				'-StubPath',
				join(options.dataDir, 'desktop', STUB_ARCHIVE),
				'-PollSeconds',
				'0',
				'-IdleChecks',
				'2',
			],
			{ encoding: 'utf8', timeout: 60_000 },
		);

	it('puts the stub back after a Fluxer update wiped it', () => {
		install(options);
		rmSync(file('_app.asar'));
		rmSync(file('_app.asar.unpacked'), { recursive: true });
		const updated = writeAsar({ 'package.json': JSON.stringify({ ...fluxerPackage, version: '2026.1201.1' }), 'dist/main/index.js': '"use strict";' });
		writeFileSync(file('app.asar'), updated);
		mkdirSync(file('app.asar.unpacked'));

		const result = runRepair();
		expect(`${result.stderr}${result.stdout}`).toBe('');
		expect(result.status).toBe(0);
		expect(readFileSync(file('_app.asar'))).toEqual(updated);
		expect(existsSync(file('_app.asar.unpacked'))).toBe(true);
		expect(status(options)).toBe('installed');
		expect(fluxerVersion(options.resourcesDir)).toBe('2026.1201.1');
	}, 70_000);

	it('still runs after the process that launched it is gone', async () => {
		options.resourcesDir = join(root, "it's & here", 'current', 'resources');
		mkdirSync(options.resourcesDir, { recursive: true });
		writeFileSync(file('app.asar'), originalAsar);
		install(options);
		rmSync(file('_app.asar'));
		writeFileSync(file('app.asar'), originalAsar);

		const desktop = join(options.dataDir, 'desktop');
		const launcher = pathToFileURL(resolve(import.meta.dirname, '../src/autoRepair.ts')).href;
		const args = [join(desktop, AUTO_REPAIR_SCRIPT), options.resourcesDir, join(desktop, STUB_ARCHIVE)].map((arg) => JSON.stringify(arg));
		const code = `import { launchAutoRepair } from ${JSON.stringify(launcher)}; launchAutoRepair(${args.join(', ')}, 2); process.exit(0);`;
		const parent = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
		expect(parent.status).toBe(0);
		expect(status(options)).toBe('not-installed');

		await vi.waitFor(() => expect(status(options)).toBe('installed'), { timeout: 20_000, interval: 250 });
	}, 30_000);

	it('leaves things alone when there was no update', () => {
		install(options);
		const before = readFileSync(file('app.asar'));
		expect(runRepair().status).toBe(0);
		expect(readFileSync(file('app.asar'))).toEqual(before);
		expect(status(options)).toBe('installed');
	}, 70_000);
});
