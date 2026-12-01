import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSettingsFile, writeSettingsFile } from '../src/settingsFile.ts';

let dir: string;
let file: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'refract-settings-'));
	file = join(dir, 'settings.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('settings file', () => {
	it('round-trips a JSON object', () => {
		expect(readSettingsFile(file)).toBeNull();
		expect(writeSettingsFile(file, '{"refract:v1:plugins":"{\\"a\\":true}"}')).toBe(true);
		expect(readSettingsFile(file)).toBe('{"refract:v1:plugins":"{\\"a\\":true}"}');
	});

	it('refuses anything that is not a JSON object', () => {
		writeFileSync(file, '{"kept":"yes"}');
		for (const bad of ['[]', 'null', 'not json', 42, '"x"', 'x'.repeat(2 * 1024 * 1024)]) {
			expect(writeSettingsFile(file, bad)).toBe(false);
		}
		expect(readFileSync(file, 'utf8')).toBe('{"kept":"yes"}');
	});
});
