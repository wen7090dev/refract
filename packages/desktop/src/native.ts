import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CallResult, PageScript } from './ipc.ts';
import { pluginDataStore } from './pluginData.ts';
import { readSettingsFile, writeSettingsFile } from './settingsFile.ts';
import { fetchReleases, installRelease } from './updater.ts';

export interface NativeOptions {
	/** Refract's own folder: settings, plugins, backups and, in `desktop`, the code. */
	dataDir: string;
	repo: string;
	version: string;
	openFolder(path: string): void;
	showFile(path: string): void;
	log(...parts: unknown[]): void;
}

type Method = (...args: unknown[]) => unknown;

function pageScripts(desktopDir: string, pluginsDir: string): PageScript[] {
	const core = { name: 'renderer.js', code: `${readFileSync(join(desktopDir, 'renderer.js'), 'utf8')}\n//# sourceURL=refract:///renderer.js` };
	let names: string[] = [];
	try {
		names = readdirSync(pluginsDir)
			.filter((name) => name.endsWith('.js'))
			.sort();
	} catch {
		// No plugins folder yet.
	}
	const plugins = names.flatMap((name) => {
		try {
			return [{ name, code: `${readFileSync(join(pluginsDir, name), 'utf8')}\n//# sourceURL=refract-plugin:///${name}` }];
		} catch {
			return [];
		}
	});
	return [core, ...plugins];
}

/** Everything the page may ask of the main process. The arguments come from the page: each method checks its own. */
export function createNative({ dataDir, repo, version, openFolder, showFile, log }: NativeOptions) {
	const desktopDir = join(dataDir, 'desktop');
	const pluginsDir = join(dataDir, 'plugins');
	const settingsPath = join(dataDir, 'settings.json');
	const store = pluginDataStore(join(dataDir, 'data'));
	const open = (folder: string): void => {
		mkdirSync(folder, { recursive: true });
		openFolder(folder);
	};

	const calls: Record<string, Method> = {
		scripts: () => pageScripts(desktopDir, pluginsDir),
		readSettings: () => readSettingsFile(settingsPath),
		writeSettings: (json) => writeSettingsFile(settingsPath, json),
		openPluginsFolder: () => open(pluginsDir),
		// The page picks the content, never the path: backups only land in Refract's own folder.
		saveBackup: (json) => {
			if (typeof json !== 'string' || json.length > 5_000_000) throw new Error('Expected a settings backup');
			const folder = join(dataDir, 'backups');
			mkdirSync(folder, { recursive: true });
			const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
			const path = join(folder, `refract-settings-${stamp}.json`);
			writeFileSync(path, json);
			showFile(path);
			return path;
		},
		'data.read': (id, name) => store.read(id, name),
		'data.write': (id, name, text) => store.write(id, name, text),
		'data.readFile': (id, name) => store.readFile(id, name),
		'data.writeFile': (id, name, bytes) => store.writeFile(id, name, bytes),
		'data.remove': (id, name) => store.remove(id, name),
		'data.list': (id) => store.list(id),
		'data.size': (id) => store.size(id),
		'data.clear': (id) => store.clear(id),
		'data.open': (id) => open(store.folder(id)),
	};

	const invocations: Record<string, Method> = {
		releases: () => fetchReleases(repo),
		install: async (wanted) => {
			if (typeof wanted !== 'string') throw new Error('Expected a version');
			const release = (await fetchReleases(repo)).find((candidate) => candidate.version === wanted);
			if (!release) throw new Error(`Release ${wanted} not found`);
			const installed = await installRelease(release, { repo, currentVersion: version, desktopDir, pluginsDir });
			log(`updated to ${wanted}: ${installed.join(', ')}`);
			return installed;
		},
	};

	const find = (methods: Record<string, Method>, name: unknown): Method => {
		if (typeof name !== 'string' || !Object.hasOwn(methods, name)) throw new Error(`Unknown request ${String(name)}`);
		return methods[name]!;
	};

	return {
		call(name: unknown, args: readonly unknown[]): CallResult {
			try {
				return { value: find(calls, name)(...args) };
			} catch (error) {
				return { error: error instanceof Error ? error.message : String(error) };
			}
		},
		async invoke(name: unknown, args: readonly unknown[]): Promise<unknown> {
			return find(invocations, name)(...args);
		},
	};
}
