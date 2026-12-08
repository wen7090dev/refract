import { beforeEach, describe, expect, it, vi } from 'vitest';

// storage.ts picks its backend when it is first imported: give it an in-memory desktop settings file.
let file: string | null = null;
vi.stubGlobal('RefractNative', {
	readSettings: () => file,
	writeSettings: (json: string) => {
		file = json;
		return true;
	},
});

const { exportSettings, importSettings, readJson, writeJson, isRecord } = await import('../src/storage.ts');
const { nextBoot, FAILED_STARTS_LIMIT } = await import('../src/safeMode.ts');
const { PluginManager } = await import('../src/plugins/manager.ts');
const { createSettings } = await import('../src/plugins/settings.ts');

beforeEach(() => {
	writeJson('plugins', {});
});

describe('safe mode', () => {
	it('starts in safe mode after too many unfinished starts, then tries plugins again', () => {
		let failed = 0;
		const modes: boolean[] = [];
		for (let start = 0; start < FAILED_STARTS_LIMIT + 2; start++) {
			const next = nextBoot(failed);
			modes.push(next.safeMode);
			failed = next.failed;
		}
		expect(modes).toEqual([false, false, false, true, false]);
	});

	it('keeps every plugin off except Refract itself', () => {
		writeJson('plugins', { demo: true });
		const manager = new PluginManager({ safeMode: true });
		manager.register({ id: 'demo', name: 'Demo', description: '', authors: [], version: '1' });
		manager.register({ id: 'core-tab', name: 'Core', description: '', authors: [], version: '1', required: true });
		expect(manager.get('demo')?.enabled).toBe(false);
		expect(manager.get('core-tab')?.enabled).toBe(true);
		expect(readJson('plugins', isRecord, {})).toEqual({ demo: true });
	});
});

describe('broken patches', () => {
	it('turns off a plugin whose patch no longer matches Fluxer', async () => {
		writeJson('plugins', { demo: true });
		const start = vi.fn();
		const manager = new PluginManager();
		manager.register({
			id: 'demo',
			name: 'Demo',
			description: '',
			authors: [],
			version: '1',
			patches: [{ find: 'someCode', replacement: { match: 'a', replace: 'b' } }],
			start,
		});
		manager.recordReports([{ pluginId: 'demo', find: 'someCode', status: 'no-effect', error: 'replacement #0 did not match' }]);
		await manager.startAll();
		expect(manager.get('demo')?.broken).toBe(true);
		expect(start).not.toHaveBeenCalled();
	});

	it('tolerates misses on patches meant for every match', async () => {
		writeJson('plugins', { demo: true });
		const manager = new PluginManager();
		manager.register({
			id: 'demo',
			name: 'Demo',
			description: '',
			authors: [],
			version: '1',
			patches: [{ find: 'someCode', all: true, replacement: { match: 'a', replace: 'b' } }],
		});
		manager.recordReports([{ pluginId: 'demo', find: 'someCode', status: 'no-effect' }]);
		await manager.startAll();
		expect(manager.get('demo')?.broken).toBe(false);
		expect(manager.get('demo')?.running).toBe(true);
	});
});

describe('settings backup', () => {
	it('exports and restores settings, without the start counter', () => {
		writeJson('plugins', { demo: true });
		writeJson('settings:demo', { size: 3 });
		writeJson('boot', { failed: 2 });
		const backup = exportSettings();
		expect(JSON.parse(backup).values).toEqual({ plugins: { demo: true }, 'settings:demo': { size: 3 } });

		writeJson('plugins', {});
		writeJson('boot', { failed: 1 });
		expect(importSettings(backup)).toBe(2);
		expect(readJson('plugins', isRecord, {})).toEqual({ demo: true });
		expect(readJson('boot', isRecord, {})).toEqual({ failed: 1 });
	});

	it('refuses files that are not a backup', () => {
		expect(() => importSettings('{"values":{}}')).toThrow('not a Refract settings backup');
		expect(() => importSettings('not json')).toThrow('not a Refract settings backup');
	});
});

describe('settings listeners', () => {
	it('tells listeners which setting changed, until they unsubscribe', () => {
		const settings = createSettings('listen', { on: { type: 'boolean', label: 'On', default: false as boolean } });
		const seen: string[] = [];
		const stop = settings.onChange((key) => seen.push(key));
		settings.set('on', true);
		stop();
		settings.set('on', false);
		expect(seen).toEqual(['on']);
	});
});
