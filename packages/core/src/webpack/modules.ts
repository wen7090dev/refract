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

// Export getters throw while a module is still initialising (circular imports), so read them defensively.
function read(object: Exports, key: string): unknown {
	try {
		return object[key];
	} catch {
		return undefined;
	}
}

function candidates(exports: unknown): unknown[] {
	const object = asObject(exports);
	if (!object) return [];
	return [exports, ...Object.keys(object).map((key) => read(object, key))];
}

// Lookups below only return modules Fluxer has already run. Running a module ourselves, out of
// Fluxer's own order, can leave it half-initialised in the module cache and crash the app later.
function loadedExports(id: string | number): unknown {
	return loadedModules().get(String(id))?.exports;
}

/** Runs a module if needed. Only safe once Fluxer has finished booting; prefer the lookups. */
function requireModule(id: string | number): unknown {
	const require = getRequire();
	if (!require || !(String(id) in require.m)) return undefined;
	try {
		return require(id);
	} catch {
		return undefined;
	}
}

export function byPath<T = unknown>(path: string): T | undefined {
	const id = moduleIndex()?.entry(path)?.id;
	return id === undefined ? undefined : (loadedExports(id) as T | undefined);
}

function exportOf<T = unknown>(path: string, name: string): T | undefined {
	const exports = asObject(byPath(path));
	if (!exports) return undefined;
	const key = moduleIndex()?.exportKey(path, name) ?? name;
	return read(exports, key) as T | undefined;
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
			return loadedExports(id) as T | undefined;
		}
	}
	return undefined;
}

export function waitFor<T>(find: () => T | undefined, timeoutMs = 30_000): Promise<T> {
	const found = find();
	if (found !== undefined) return Promise.resolve(found);

	return new Promise((resolve, reject) => {
		let scheduled: ReturnType<typeof setTimeout> | null = null;
		const finish = (): void => {
			clearTimeout(timer);
			if (scheduled) clearTimeout(scheduled);
			stop();
		};
		const timer = setTimeout(() => {
			finish();
			reject(new Error('Refract.modules.waitFor timed out'));
		}, timeoutMs);
		// Thousands of modules load at boot: check at most every 100 ms instead of after each one.
		const stop = onModuleLoaded(() => {
			scheduled ??= setTimeout(() => {
				scheduled = null;
				const value = find();
				if (value === undefined) return;
				finish();
				resolve(value);
			}, 100);
		});
	});
}

/**
 * Waits for one of Fluxer's stores. Its source path is tried first; when Fluxer moved the file, or serves
 * no module map (web app), the store is recognised by the names of its methods.
 */
export async function waitForStore<T>(path: string, props: readonly string[], timeoutMs = 15_000): Promise<T | null> {
	const find = (): T | undefined => (moduleIndex()?.entry(path) ? storeOf<T>(path) : findByProps<T>(...props));
	return waitFor(find, timeoutMs).catch(() => findByProps<T>(...props) ?? null);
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
	waitForStore,
};

export type ModulesApi = typeof modules;
