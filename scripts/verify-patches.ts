import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { bundledRendererDir, findResourcesDir } from '../packages/desktop/src/paths.ts';
import { patchChunk } from '../packages/core/src/patching/patchEngine.ts';
import type { PluginPatch } from '../packages/core/src/patching/types.ts';
import { HOOK_NAMES, hookPatches } from '../packages/core/src/plugins/hooks.ts';
import { settingsTabPatches } from '../packages/core/src/plugins/settingsTab.ts';
import type { Plugin } from '../packages/core/src/plugins/types.ts';
import { parseModuleMap, type ModuleMap } from '../packages/core/src/webpack/moduleMap.ts';
import { bundledPluginNames, bundledPluginPath } from './plugins.ts';

const bundled = await Promise.all(
	bundledPluginNames().map(async (name) => ((await import(pathToFileURL(bundledPluginPath(name)).href)) as { default: Plugin }).default),
);
const patchSets = [
	{ id: 'settings-tab', patches: settingsTabPatches },
	{ id: 'hooks', patches: HOOK_NAMES.flatMap(hookPatches) },
	...bundled.map((plugin) => ({ id: plugin.id, patches: plugin.patches ?? [] })),
];

interface Source {
	label: string;
	map: ModuleMap;
	readFile(file: string): Promise<string>;
	/** Every script, when they are cheap to read: a patch must not match outside its module either. */
	allFiles?: string[];
}

function desktopSource(): Source | null {
	const resources = findResourcesDir('stable');
	if (!resources) return null;
	const renderer = bundledRendererDir(resources);
	if (!existsSync(join(renderer, 'module-map.json'))) return null;
	const map = parseModuleMap(JSON.parse(readFileSync(join(renderer, 'module-map.json'), 'utf8')));
	return {
		label: `desktop ${map.build.version}`,
		map,
		readFile: async (file) => readFileSync(join(renderer, file), 'utf8'),
		allFiles: readdirSync(join(renderer, 'assets'))
			.filter((name) => name.endsWith('.js'))
			.map((name) => `assets/${name}`),
	};
}

async function webSource(origin: string): Promise<Source> {
	const map = parseModuleMap(await (await fetch(`${origin}/module-map.json`)).json());
	const html = await (await fetch(origin)).text();
	const entry = /<script[^>]+data-fluxer-entry[^>]+src="([^"]+)"/.exec(html)?.[1] ?? /<script[^>]+src="([^"]+\/assets\/[^"]+)"/.exec(html)?.[1];
	if (!entry) throw new Error(`Could not find the asset base in ${origin}`);
	const assetBase = new URL('..', new URL(entry, origin)).href;

	return {
		label: `web ${map.build.version} (${map.build.channel})`,
		map,
		readFile: async (file) => {
			const response = await fetch(new URL(file, assetBase));
			if (!response.ok) throw new Error(`HTTP ${response.status} for ${file}`);
			return response.text();
		},
	};
}

// A module that rspack inlined into another one lives in that module's files.
function filesOf(map: ModuleMap, path: string): string[] {
	const entry = map.modules[path];
	if (!entry) return [];
	if (entry.files) return entry.files;
	if (entry.concatenatedInto === undefined) return [];
	const host = Object.values(map.modules).find((candidate) => candidate.id === entry.concatenatedInto);
	return host?.files ?? [];
}

async function verify(source: Source): Promise<number> {
	console.log(`\n== ${source.label}`);
	let failures = 0;

	for (const plugin of patchSets) {
		for (const patch of plugin.patches) {
			const pluginPatch: PluginPatch = { ...patch, pluginId: plugin.id };
			const label = `${plugin.id} › ${String(patch.find)}`;
			const files = patch.module ? filesOf(source.map, patch.module) : [];

			if (!patch.module) {
				console.log(`  ?  ${label}: no "module" hint, skipped`);
				continue;
			}
			if (files.length === 0) {
				console.log(`  ✗  ${label}: ${patch.module} is not in module-map.json any more`);
				failures++;
				continue;
			}

			const statuses = await Promise.all(
				(source.allFiles ?? files).map(async (file) => patchChunk(await source.readFile(file), [pluginPatch]).reports.map((r) => r.status)),
			);
			const flat = statuses.flat();
			if (flat.includes('applied') && (patch.all || flat.every((status) => status === 'applied'))) {
				console.log(`  ✓  ${label}`);
			} else {
				const reports = statuses.flat().length === 0 ? 'find string not found' : flat.join(', ');
				console.log(`  ✗  ${label}: ${reports}`);
				failures++;
			}
		}
	}
	return failures;
}

const { values } = parseArgs({
	options: {
		web: { type: 'boolean', default: false },
		desktop: { type: 'boolean', default: false },
		origin: { type: 'string', default: 'https://web.fluxer.app' },
	},
});
const both = !values.web && !values.desktop;
let failures = 0;

if (values.desktop || both) {
	const desktop = desktopSource();
	if (desktop) failures += await verify(desktop);
	else console.log('\n== desktop: no local Fluxer install found, skipped');
}
if (values.web || both) {
	failures += await verify(await webSource(values.origin));
}

console.log(failures === 0 ? '\nAll patches apply.' : `\n${failures} patch(es) need attention.`);
process.exitCode = failures === 0 ? 0 : 1;
