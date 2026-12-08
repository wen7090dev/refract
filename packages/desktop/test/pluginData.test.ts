import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { pluginDataStore } from '../src/pluginData.ts';

const base = mkdtempSync(join(tmpdir(), 'refract-data-'));
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('plugin data folder', () => {
	it('keeps text and binary files per plugin, and clears them', () => {
		const store = pluginDataStore(base);
		expect(store.write('my-plugin', 'log.json', '{"a":1}')).toBe(true);
		expect(store.writeFile('my-plugin', 'att-1-0.png', new Uint8Array([1, 2, 3]))).toBe(true);
		expect(store.read('my-plugin', 'log.json')).toBe('{"a":1}');
		expect([...(store.readFile('my-plugin', 'att-1-0.png') ?? [])]).toEqual([1, 2, 3]);
		expect(store.list('my-plugin').sort()).toEqual(['att-1-0.png', 'log.json']);
		expect(store.size('my-plugin')).toBe(10);
		expect(store.read('other-plugin', 'log.json')).toBeNull();

		store.clear('my-plugin');
		expect(store.list('my-plugin')).toEqual([]);
	});

	it('never lets a name or plugin id leave the plugin folder', () => {
		const store = pluginDataStore(base);
		for (const name of ['../x', '..\\x', 'a/b', '/etc/passwd', 'C:\\x', '.hidden', '']) {
			expect(() => store.write('my-plugin', name, 'x')).toThrow('Invalid file name');
		}
		for (const id of ['..', 'Bad', 'a/b', 42]) {
			expect(() => store.read(id, 'log.json')).toThrow('Invalid plugin id');
		}
		expect(store.write('my-plugin', 'log.json', 42)).toBe(false);
		expect(store.writeFile('my-plugin', 'a.bin', 'not bytes')).toBe(false);
	});
});
