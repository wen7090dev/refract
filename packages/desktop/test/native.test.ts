import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFluxerUrl, PLUGIN_DATA_METHODS } from '../src/ipc.ts';
import { createNative } from '../src/native.ts';

let dataDir = '';
const openFolder = vi.fn();
const showFile = vi.fn();
const native = () => createNative({ dataDir, repo: 'a/b', version: '1.0.0', openFolder, showFile, log: () => {} });

beforeEach(() => {
	dataDir = mkdtempSync(join(tmpdir(), 'refract-native-'));
	mkdirSync(join(dataDir, 'desktop'));
	writeFileSync(join(dataDir, 'desktop', 'renderer.js'), 'core()');
});
afterEach(() => rmSync(dataDir, { recursive: true, force: true }));

describe('native requests', () => {
	it('gives the core first, then the plugins in order', () => {
		expect(native().call('scripts', [])).toMatchObject({ value: [{ name: 'renderer.js' }] });
		mkdirSync(join(dataDir, 'plugins'));
		for (const name of ['b.js', 'a.js', 'notes.txt']) writeFileSync(join(dataDir, 'plugins', name), name);
		const { value } = native().call('scripts', []) as { value: Array<{ name: string; code: string }> };
		expect(value.map(({ name }) => name)).toEqual(['renderer.js', 'a.js', 'b.js']);
		expect(value[0]?.code).toContain('core()');
	});

	it('saves settings and backups in its own folder only', () => {
		expect(native().call('writeSettings', ['{"a":"b"}'])).toEqual({ value: true });
		expect(native().call('readSettings', [])).toEqual({ value: '{"a":"b"}' });
		const { value: path } = native().call('saveBackup', ['{}', 'C:/elsewhere']) as { value: string };
		expect(path.startsWith(join(dataDir, 'backups'))).toBe(true);
		expect(readFileSync(path, 'utf8')).toBe('{}');
		expect(showFile).toHaveBeenCalledWith(path);
	});

	it('has every plugin data method the preload exposes', () => {
		for (const name of PLUGIN_DATA_METHODS) {
			const content = name === 'writeFile' ? new Uint8Array(1) : 'z';
			expect(native().call(`data.${name}`, ['../x', 'y', content])).toEqual({ error: 'Invalid plugin id' });
		}
		expect(native().call('data.write', ['my-plugin', 'log.txt', 'hi'])).toEqual({ value: true });
		native().call('data.open', ['my-plugin']);
		expect(openFolder).toHaveBeenCalledWith(join(dataDir, 'data', 'my-plugin'));
		expect(existsSync(join(dataDir, 'data', 'my-plugin', 'log.txt'))).toBe(true);
	});

	it('refuses anything else', async () => {
		expect(native().call('constructor', [])).toEqual({ error: 'Unknown request constructor' });
		expect(native().call('install', ['2.0.0'])).toEqual({ error: 'Unknown request install' });
		await expect(native().invoke('install', [2])).rejects.toThrow('Expected a version');
		await expect(native().invoke('readSettings', [])).rejects.toThrow('Unknown request');
	});

	it('only trusts pages of Fluxer', () => {
		expect(['fluxer-app://app/channels', 'https://web.fluxer.app/', 'https://fluxer.app'].every(isFluxerUrl)).toBe(true);
		expect(['https://evil.app', 'https://notfluxer.app', 'file:///c', 'about:blank', 'data:,x', ''].some(isFluxerUrl)).toBe(false);
	});
});
