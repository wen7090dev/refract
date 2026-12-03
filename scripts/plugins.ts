import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const pluginsDir = resolve(import.meta.dirname, '..', 'plugins');

// Every plugin shipped with Refract is one file in plugins/, named after its id.
export function bundledPluginNames(): string[] {
	return readdirSync(pluginsDir)
		.filter((name) => name.endsWith('.ts'))
		.map((name) => name.slice(0, -'.ts'.length))
		.sort();
}

export function bundledPluginPath(name: string): string {
	return join(pluginsDir, `${name}.ts`);
}
