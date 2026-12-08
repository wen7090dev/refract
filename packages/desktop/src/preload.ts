import { contextBridge, ipcRenderer, shell, webFrame } from 'electron';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { log } from './log.ts';
import { pluginDataStore } from './pluginData.ts';
import { readSettingsFile, writeSettingsFile } from './settingsFile.ts';
import { DOWNLOAD_CHANNEL, type Download, fetchReleases, installRelease } from './updater.ts';

declare const __REFRACT_VERSION__: string;
declare const __REFRACT_REPO__: string;

const downloadInMain: Download = async (url) => Buffer.from((await ipcRenderer.invoke(DOWNLOAD_CHANNEL, url)) as Uint8Array);

const SKIPPED_PROTOCOLS =new Set(['file:', 'about:', 'data:', 'devtools:', 'chrome:', 'chrome-extension:']);

function isFluxerFrame(): boolean {
	if (!process.isMainFrame || SKIPPED_PROTOCOLS.has(location.protocol)) return false;
	if (location.protocol === 'https:' || location.protocol === 'http:') {
		return location.hostname === 'fluxer.app' || location.hostname.endsWith('.fluxer.app');
	}
	return true;
}

function userPlugins(directory: string): Array<{ name: string; code: string }> {
	try {
		return readdirSync(directory)
			.filter((name) => name.endsWith('.js'))
			.sort()
			.map((name) => ({ name, code: `${readFileSync(join(directory, name), 'utf8')}\n//# sourceURL=refract-plugin:///${name}` }));
	} catch {
		return [];
	}
}

// executeJavaScript only says "Script failed to execute", so the page reports its own error back.
function run(code: string, label: string): void {
	const wrapped = `(() => { try { ${code}\n; return null; } catch (error) { return String(error && error.stack || error); } })()`;
	webFrame
		.executeJavaScript(wrapped)
		.then((error: unknown) => {
			if (error) log('preload', `${label} threw in the page:`, error);
		})
		.catch((error: unknown) => log('preload', `${label} could not run`, error));
}

// Fluxer reconciles localStorage with its own store on startup and drops keys it does not know,
// so on desktop Refract keeps its settings in a file next to the payload.
function exposeSettingsStore(): void {
	const settingsPath = join(__dirname, '..', 'settings.json');
	const pluginsDir = join(__dirname, '..', 'plugins');
	const pluginData = pluginDataStore(join(__dirname, '..', 'data'));
	contextBridge.exposeInMainWorld('RefractNative', {
		updates: {
			releases: () => fetchReleases(__REFRACT_REPO__),
			install: async (version: unknown) => {
				if (typeof version !== 'string') throw new Error('Expected a version');
				const release = (await fetchReleases(__REFRACT_REPO__)).find((candidate) => candidate.version === version);
				if (!release) throw new Error(`Release ${version} not found`);
				const target = { repo: __REFRACT_REPO__, currentVersion: __REFRACT_VERSION__, desktopDir: __dirname, pluginsDir };
				const installed = await installRelease(release, target, downloadInMain);
				log('preload', `updated to ${version}: ${installed.join(', ')}`);
				return installed;
			},
		},
		openPluginsFolder: () => {
			mkdirSync(pluginsDir, { recursive: true });
			void shell.openPath(pluginsDir);
		},
		data: {
			read: (pluginId: unknown, name: unknown) => pluginData.read(pluginId, name),
			write: (pluginId: unknown, name: unknown, text: unknown) => pluginData.write(pluginId, name, text),
			readFile: (pluginId: unknown, name: unknown) => pluginData.readFile(pluginId, name),
			writeFile: (pluginId: unknown, name: unknown, bytes: unknown) => pluginData.writeFile(pluginId, name, bytes),
			remove: (pluginId: unknown, name: unknown) => pluginData.remove(pluginId, name),
			list: (pluginId: unknown) => pluginData.list(pluginId),
			size: (pluginId: unknown) => pluginData.size(pluginId),
			clear: (pluginId: unknown) => pluginData.clear(pluginId),
			open: (pluginId: unknown) => {
				const folder = pluginData.folder(pluginId);
				mkdirSync(folder, { recursive: true });
				void shell.openPath(folder);
			},
		},
		// The page picks the content, never the path: backups only land in Refract's own folder.
		saveBackup: (json: unknown) => {
			if (typeof json !== 'string' || json.length > 5_000_000) throw new Error('Expected a settings backup');
			const folder = join(__dirname, '..', 'backups');
			mkdirSync(folder, { recursive: true });
			const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
			const path = join(folder, `refract-settings-${stamp}.json`);
			writeFileSync(path, json);
			shell.showItemInFolder(path);
			return path;
		},
		readSettings: () => readSettingsFile(settingsPath),
		writeSettings: (json: unknown) => {
			try {
				return writeSettingsFile(settingsPath, json);
			} catch (error) {
				log('preload', 'could not save settings', error);
				return false;
			}
		},
	});
}

if (isFluxerFrame()) {
	log('preload', `injecting into ${location.href}`);
	try {
		exposeSettingsStore();
		run(`${readFileSync(join(__dirname, 'renderer.js'), 'utf8')}\n//# sourceURL=refract:///renderer.js`, 'renderer.js');
		for (const plugin of userPlugins(join(__dirname, '..', 'plugins'))) run(plugin.code, plugin.name);
	} catch (error) {
		log('preload', 'failed to inject', error);
	}
}
