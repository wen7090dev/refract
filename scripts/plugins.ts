import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const pluginsDir = resolve(import.meta.dirname, '..', 'plugins');

// Ignored by git: these plugins are built on this machine but never published.
const privateDir = join(pluginsDir, 'private');

function pluginNames(directory: string): string[] {
	if (!existsSync(directory)) return [];
	return readdirSync(directory)
		.filter((name) => name.endsWith('.ts'))
		.map((name) => name.slice(0, -'.ts'.length));
}

export function privatePluginNames(): string[] {
	return pluginNames(privateDir);
}

// Every plugin shipped with Refract is one file in plugins/, named after its id.
export function bundledPluginNames(): string[] {
	return [...pluginNames(pluginsDir), ...privatePluginNames()].sort();
}

export function bundledPluginPath(name: string): string {
	const path = join(privateDir, `${name}.ts`);
	return existsSync(path) ? path : join(pluginsDir, `${name}.ts`);
}
