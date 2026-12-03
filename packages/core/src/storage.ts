import type { ReleaseInfo } from './updates/version.ts';

const PREFIX = 'refract:v1:';

interface Backend {
	get(key: string): string | null;
	set(key: string, value: string): void;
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
	updates?: NativeUpdates;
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
	};
}

// Browser: localStorage. Fluxer removes window.localStorage once it has booted (to keep tokens away
// from scripts injected later), so keep the reference available at startup.
function localStorageBackend(): Backend | null {
	try {
		const storage = globalThis.localStorage;
		if (!storage) return null;
		return { get: (key) => storage.getItem(key), set: (key, value) => storage.setItem(key, value) };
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

export function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}
