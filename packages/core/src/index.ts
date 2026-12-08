import { patchChunk } from './patching/patchEngine.ts';
import { installScriptGate, isAssetChunk } from './patching/scriptGate.ts';
import { PluginManager } from './plugins/manager.ts';
import { createSettingsTab } from './plugins/settingsTab.ts';
import { definePlugin, type Plugin } from './plugins/types.ts';
import { HEALTHY_AFTER_MS, enterBoot, markHealthy } from './safeMode.ts';
import { showSafeModeBanner } from './ui/safeModeBanner.ts';
import { openSettingsPanel } from './ui/settingsPanel.ts';
import { watchForUpdates } from './ui/updateBanner.ts';
import { Updater } from './updates/updater.ts';
import { modules } from './webpack/modules.ts';
import { captureWebpackRequire, whenRequireReady } from './webpack/registry.ts';

declare const __REFRACT_VERSION__: string;
declare const __REFRACT_REPO__: string;

interface RefractGlobal {
	version: string;
	modules: typeof modules;
	plugins: {
		register(plugin: Plugin): void;
		list: PluginManager['list'];
		setEnabled: PluginManager['setEnabled'];
		self: PluginManager['self'];
	};
	safeMode: boolean;
	definePlugin: typeof definePlugin;
	openSettings(): void;
	checkForUpdates(): Promise<void>;
}

declare global {
	var Refract: RefractGlobal | undefined;
}

function isShortcut(event: KeyboardEvent): boolean {
	return event.ctrlKey && event.altKey && event.shiftKey && event.code === 'KeyR';
}

function boot(): void {
	if (globalThis.Refract) return;

	const safeMode = enterBoot();
	const manager = new PluginManager({ safeMode });
	const updater = new Updater(__REFRACT_VERSION__, __REFRACT_REPO__);
	const openSettings = (): void => openSettingsPanel(manager, updater);
	manager.register(createSettingsTab(manager, updater));

	globalThis.Refract = {
		version: __REFRACT_VERSION__,
		modules,
		plugins: {
			register: (plugin) => manager.register(plugin),
			list: () => manager.list(),
			setEnabled: (id, enabled) => manager.setEnabled(id, enabled),
			self: (id) => manager.self(id),
		},
		definePlugin,
		safeMode,
		openSettings,
		checkForUpdates: () => updater.check(),
	};

	captureWebpackRequire();

	installScriptGate({
		isAppChunk: (url) => isAssetChunk(url) && manager.bootPatches().length > 0,
		transform: (source) => {
			const patches = manager.bootPatches();
			if (patches.length === 0) return source;
			const result = patchChunk(source, patches);
			manager.recordReports(result.reports);
			return result.source;
		},
	});

	window.addEventListener(
		'keydown',
		(event) => {
			if (!isShortcut(event)) return;
			event.preventDefault();
			event.stopPropagation();
			openSettings();
		},
		true,
	);

	void Promise.all([whenRequireReady(), modules.ready()])
		.then(() => {
			setTimeout(markHealthy, HEALTHY_AFTER_MS);
			return manager.startAll();
		})
		.then(() => {
			if (safeMode) showSafeModeBanner(openSettings);
		});
	watchForUpdates(updater);
	updater.start();
	console.info(`[Refract] v${__REFRACT_VERSION__} loaded. Ctrl+Alt+Shift+R opens the plugin settings.`);
}

boot();
