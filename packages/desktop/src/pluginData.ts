import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PLUGIN_ID = /^[a-z][a-z0-9-]{1,40}$/;
// One flat folder per plugin: no slashes, so a name can never point outside of it.
const FILE_NAME = /^[\w][\w.-]{0,119}$/;
export const MAX_TEXT_BYTES = 20 * 1024 * 1024;
export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export interface PluginDataStore {
	folder(pluginId: unknown): string;
	read(pluginId: unknown, name: unknown): string | null;
	write(pluginId: unknown, name: unknown, text: unknown): boolean;
	readFile(pluginId: unknown, name: unknown): Uint8Array | null;
	writeFile(pluginId: unknown, name: unknown, bytes: unknown): boolean;
	remove(pluginId: unknown, name: unknown): void;
	list(pluginId: unknown): string[];
	size(pluginId: unknown): number;
	clear(pluginId: unknown): void;
}

/** What plugins keep on disk, in <baseDir>/<plugin id>/. Every argument comes from the page, so all of it is checked. */
export function pluginDataStore(baseDir: string): PluginDataStore {
	const folder = (pluginId: unknown): string => {
		if (typeof pluginId !== 'string' || !PLUGIN_ID.test(pluginId)) throw new Error('Invalid plugin id');
		return join(baseDir, pluginId);
	};
	const file = (pluginId: unknown, name: unknown): string => {
		if (typeof name !== 'string' || !FILE_NAME.test(name)) throw new Error('Invalid file name');
		return join(folder(pluginId), name);
	};
	const save = (path: string, content: string | Uint8Array): void => {
		mkdirSync(join(path, '..'), { recursive: true });
		const temp = `${path}.tmp`;
		writeFileSync(temp, content);
		renameSync(temp, path);
	};

	return {
		folder,
		read: (pluginId, name) => {
			const path = file(pluginId, name);
			return existsSync(path) ? readFileSync(path, 'utf8') : null;
		},
		write: (pluginId, name, text) => {
			if (typeof text !== 'string' || text.length > MAX_TEXT_BYTES) return false;
			save(file(pluginId, name), text);
			return true;
		},
		readFile: (pluginId, name) => {
			const path = file(pluginId, name);
			return existsSync(path) ? new Uint8Array(readFileSync(path)) : null;
		},
		writeFile: (pluginId, name, bytes) => {
			if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_FILE_BYTES) return false;
			save(file(pluginId, name), bytes);
			return true;
		},
		remove: (pluginId, name) => rmSync(file(pluginId, name), { force: true }),
		list: (pluginId) => {
			const path = folder(pluginId);
			return existsSync(path) ? readdirSync(path).filter((name) => FILE_NAME.test(name) && !name.endsWith('.tmp')) : [];
		},
		size: (pluginId) => {
			const path = folder(pluginId);
			if (!existsSync(path)) return 0;
			return readdirSync(path).reduce((total, name) => total + statSync(join(path, name)).size, 0);
		},
		clear: (pluginId) => rmSync(folder(pluginId), { recursive: true, force: true }),
	};
}
