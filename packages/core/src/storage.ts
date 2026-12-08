import type { ReleaseInfo } from './updates/version.ts';

const PREFIX = 'refract:v1:';

interface Backend {
	get(key: string): string | null;
	set(key: string, value: string): void;
	remove(key: string): void;
	keys(): string[];
}

export interface NativeUpdates {
	releases(): Promise<ReleaseInfo[]>;
	install(version: string): Promise<string[]>;
}

// What the desktop preload exposes to the page. Absent in the browser extension.
interface RefractNative {
	readSettings(): string | null;
	writeSettings(json: string): boolean;
	openPluginsFolder?(): void;
	/** Writes a backup into Refract's backups folder and shows it. Returns its path. */
	saveBackup?(json: string): string;
	data?: NativePluginData;
	updates?: NativeUpdates;
}

export interface NativePluginData {
	read(pluginId: string, name: string): string | null;
	write(pluginId: string, name: string, text: string): boolean;
	readFile(pluginId: string, name: string): Uint8Array | null;
	writeFile(pluginId: string, name: string, bytes: Uint8Array): boolean;
	remove(pluginId: string, name: string): void;
	list(pluginId: string): string[];
	size(pluginId: string): number;
	clear(pluginId: string): void;
	open(pluginId: string): void;
}

declare global {
	var RefractNative: RefractNative | undefined;
}

// Desktop: a settings file owned by Refract, because Fluxer drops localStorage keys it does not know on startup.
function nativeBackend(native: RefractNative): Backend {
	let values: Record<string, string> = {};
	try {
		const parsed: unknown = JSON.parse(native.readSettings() ?? '{}');
		if (isRecord(parsed)) {
			values = Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
		}
	} catch {
		console.error('[Refract] settings.json is corrupted, starting from defaults');
	}
	return {
		get: (key) => values[key] ?? null,
		set: (key, value) => {
			values = { ...values, [key]: value };
			if (!native.writeSettings(JSON.stringify(values))) throw new Error('the desktop app refused to save settings');
		},
		remove: (key) => {
			if (!(key in values)) return;
			const { [key]: _removed, ...rest } = values;
			values = rest;
			native.writeSettings(JSON.stringify(values));
		},
		keys: () => Object.keys(values),
	};
}

// Browser: localStorage. Fluxer removes window.localStorage once it has booted (to keep tokens away
// from scripts injected later), so keep the reference available at startup.
function localStorageBackend(): Backend | null {
	try {
		const storage = globalThis.localStorage;
		if (!storage) return null;
		return {
			get: (key) => storage.getItem(key),
			set: (key, value) => storage.setItem(key, value),
			remove: (key) => storage.removeItem(key),
			keys: () => Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter((key): key is string => key !== null),
		};
	} catch {
		return null;
	}
}

const backend: Backend | null = globalThis.RefractNative ? nativeBackend(globalThis.RefractNative) : localStorageBackend();

export function readJson<T>(key: string, validate: (value: unknown) => value is T, fallback: T): T {
	try {
		const raw = backend?.get(PREFIX + key) ?? null;
		if (raw === null) return fallback;
		const parsed: unknown = JSON.parse(raw);
		return validate(parsed) ? parsed : fallback;
	} catch {
		return fallback;
	}
}

export function writeJson(key: string, value: unknown): void {
	if (!backend) {
		console.error('[Refract] no storage available, settings will not be saved');
		return;
	}
	try {
		backend.set(PREFIX + key, JSON.stringify(value));
	} catch (error) {
		console.error('[Refract] could not save', key, error);
	}
}

/** Raw values under Refract's prefix, for plugin data in the browser. */
export const rawStorage = {
	get: (key: string): string | null => backend?.get(PREFIX + key) ?? null,
	set: (key: string, value: string): void => backend?.set(PREFIX + key, value),
	remove: (key: string): void => backend?.remove(PREFIX + key),
	keys: (): string[] => (backend?.keys() ?? []).filter((key) => key.startsWith(PREFIX)).map((key) => key.slice(PREFIX.length)),
};

// Bookkeeping that would be wrong on another machine or after a restore. Plugin data is not settings.
const NOT_EXPORTED = new Set(['boot']);
const isExported = (name: string): boolean => !NOT_EXPORTED.has(name) && !name.startsWith('data:');
const BACKUP_FORMAT = 'refract-settings';

/** Every Refract setting (plugin choices, plugin options, updates) as a JSON backup. */
export function exportSettings(): string {
	const values: Record<string, unknown> = {};
	for (const key of backend?.keys() ?? []) {
		if (!key.startsWith(PREFIX)) continue;
		const name = key.slice(PREFIX.length);
		if (!isExported(name)) continue;
		try {
			values[name] = JSON.parse(backend?.get(key) ?? 'null');
		} catch {
			// A value that is not JSON was not written by Refract: leave it out.
		}
	}
	return JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), values }, null, 2);
}

/** Restores a backup made by exportSettings. Returns how many settings were written. Needs a reload to apply. */
export function importSettings(json: string): number {
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		throw new Error('This file is not a Refract settings backup.');
	}
	if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT || parsed.version !== 1 || !isRecord(parsed.values)) {
		throw new Error('This file is not a Refract settings backup.');
	}
	if (!backend) throw new Error('No storage is available here.');
	const entries = Object.entries(parsed.values).filter(([name]) => /^[\w:.-]{1,100}$/.test(name) && isExported(name));
	for (const [name, value] of entries) backend.set(PREFIX + name, JSON.stringify(value));
	return entries.length;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}
