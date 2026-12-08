import { rawStorage } from '../storage.ts';
import type { PluginData } from './types.ts';

const NAME = /^[\w][\w.-]{0,119}$/;

function checkName(name: string): void {
	if (!NAME.test(name)) throw new Error(`Invalid data name "${name}"`);
}

export function createPluginData(pluginId: string): PluginData {
	const native = globalThis.RefractNative?.data;
	if (native) {
		return {
			read: (name) => {
				checkName(name);
				const text = native.read(pluginId, name);
				if (text === null) return null;
				try {
					return JSON.parse(text) as unknown;
				} catch {
					return null;
				}
			},
			write: (name, value) => {
				checkName(name);
				return native.write(pluginId, name, JSON.stringify(value));
			},
			remove: (name) => {
				checkName(name);
				native.remove(pluginId, name);
			},
			clear: () => native.clear(pluginId),
			files: {
				read: (name) => {
					checkName(name);
					return native.readFile(pluginId, name);
				},
				write: (name, bytes) => {
					checkName(name);
					return native.writeFile(pluginId, name, bytes);
				},
				list: () => native.list(pluginId),
				size: () => native.size(pluginId),
				openFolder: () => native.open(pluginId),
			},
		};
	}

	const prefix = `data:${pluginId}:`;
	return {
		read: (name) => {
			checkName(name);
			const text = rawStorage.get(prefix + name);
			if (text === null) return null;
			try {
				return JSON.parse(text) as unknown;
			} catch {
				return null;
			}
		},
		write: (name, value) => {
			checkName(name);
			try {
				rawStorage.set(prefix + name, JSON.stringify(value));
				return true;
			} catch {
				return false;
			}
		},
		remove: (name) => {
			checkName(name);
			rawStorage.remove(prefix + name);
		},
		clear: () => {
			for (const key of rawStorage.keys()) if (key.startsWith(prefix)) rawStorage.remove(key);
		},
		files: null,
	};
}
