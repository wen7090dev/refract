import { factoryIds, factorySource, getRequire, loadedModules, onModuleLoaded } from './registry.ts';
import { loadModuleIndex, moduleIndex } from './moduleMap.ts';

type Exports = Record<string, unknown>;

function asObject(value: unknown): Exports | null {
	return value !== null && (typeof value === 'object' || typeof value === 'function') ? (value as Exports) : null;
}

function hasProps(value: unknown, props: readonly string[]): boolean {
	const object = asObject(value);
	if (!object) return false;
	try {
		return props.every((prop) => prop in object);
	} catch {
		return false;
	}
}

function candidates(exports: unknown): unknown[] {
	const object = asObject(exports);
	if (!object) return [];
	const values: unknown[] = [exports];
	try {
		for (const key of Object.keys(object)) values.push(object[key]);
	} catch {
		return values;
	}
	return values;
}

export function requireModule(id: string | number): unknown {
	const require = getRequire();
	if (!require) return undefined;
	if (!(String(id) in require.m)) return undefined;
	return require(id);
}

export function byPath<T = unknown>(path: string): T | undefined {
	const entry = moduleIndex()?.entry(path);
	return entry ? (requireModule(entry.id) as T | undefined) : undefined;
}

export function exportOf<T = unknown>(path: string, name: string): T | undefined {
	const exports = asObject(byPath(path));
	if (!exports) return undefined;
	const key = moduleIndex()?.exportKey(path, name) ?? name;
	return exports[key] as T | undefined;
}

export function storeOf<T = unknown>(path: string): T | undefined {
	return exportOf<T>(path, 'default');
}

export function findByProps<T = unknown>(...props: string[]): T | undefined {
	for (const module of loadedModules().values()) {
		for (const value of candidates(module.exports)) {
			if (hasProps(value, props)) return value as T;
		}
	}
	return undefined;
}

export function findByCode<T = unknown>(...snippets: string[]): T | undefined {
	for (const id of factoryIds()) {
		const source = factorySource(id);
		if (source && snippets.every((snippet) => source.includes(snippet))) {
			return requireModule(id) as T | undefined;
		}
	}
	return undefined;
}

export function waitFor<T>(find: () => T | undefined, timeoutMs = 30_000): Promise<T> {
	const found = find();
	if (found !== undefined) return Promise.resolve(found);

	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			stop();
			reject(new Error('Refract.modules.waitFor timed out'));
		}, timeoutMs);
		const stop = onModuleLoaded(() => {
			const value = find();
			if (value === undefined) return;
			clearTimeout(timer);
			stop();
			resolve(value);
		});
	});
}

export const modules = {
	ready: loadModuleIndex,
	index: moduleIndex,
	require: requireModule,
	byPath,
	exportOf,
	storeOf,
	findByProps,
	findByCode,
	waitFor,
};

export type ModulesApi = typeof modules;
