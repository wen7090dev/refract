export type ModuleFactory = (module: WebpackModule, exports: unknown, require: WebpackRequire) => void;

export interface WebpackModule {
	exports: unknown;
}

export interface WebpackRequire {
	(id: string | number): unknown;
	m: Record<string, ModuleFactory>;
}

type Listener = (id: string, exports: unknown) => void;

const loaded = new Map<string, WebpackModule>();
const originals = new Map<string, ModuleFactory>();
const listeners = new Set<Listener>();
let webpackRequire: WebpackRequire | null = null;
const requireWaiters: Array<(req: WebpackRequire) => void> = [];

export function getRequire(): WebpackRequire | null {
	return webpackRequire;
}

export function whenRequireReady(): Promise<WebpackRequire> {
	if (webpackRequire) return Promise.resolve(webpackRequire);
	return new Promise((resolve) => requireWaiters.push(resolve));
}

export function loadedModules(): ReadonlyMap<string, WebpackModule> {
	return loaded;
}

export function factorySource(id: string): string | undefined {
	return originals.get(id)?.toString();
}

export function factoryIds(): IterableIterator<string> {
	return originals.keys();
}

export function onModuleLoaded(listener: Listener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function wrapFactory(id: string, factory: ModuleFactory): ModuleFactory {
	originals.set(id, factory);
	const wrapped: ModuleFactory = function (this: unknown, module, exports, require) {
		factory.call(this, module, exports, require);
		loaded.set(id, module);
		for (const listener of listeners) {
			try {
				listener(id, module.exports);
			} catch (error) {
				console.error('[Refract] module listener threw', error);
			}
		}
	};
	wrapped.toString = () => factory.toString();
	return wrapped;
}

function adopt(require: WebpackRequire, modules: Record<string, ModuleFactory>): void {
	webpackRequire = require;

	for (const id of Object.keys(modules)) {
		const factory = modules[id];
		if (typeof factory === 'function') modules[id] = wrapFactory(id, factory);
	}

	const proxy = new Proxy(modules, {
		set(target, key, value: unknown) {
			if (typeof key === 'string' && typeof value === 'function') {
				target[key] = wrapFactory(key, value as ModuleFactory);
			} else {
				Reflect.set(target, key, value);
			}
			return true;
		},
	});
	Object.defineProperty(require, 'm', { value: proxy, writable: true, configurable: true, enumerable: true });

	for (const resolve of requireWaiters.splice(0)) resolve(require);
}

// The rspack runtime does `__webpack_require__.m = modules` once at boot.
// A setter on Function.prototype is the only point where we can see it before any module runs.
export function captureWebpackRequire(): void {
	Object.defineProperty(Function.prototype, 'm', {
		configurable: true,
		set(this: unknown, value: unknown) {
			const looksLikeRuntime =
				typeof this === 'function' && value !== null && typeof value === 'object' && this.toString().includes('exports');

			if (!looksLikeRuntime) {
				Object.defineProperty(this, 'm', { value, writable: true, configurable: true, enumerable: true });
				return;
			}
			delete (Function.prototype as { m?: unknown }).m;
			adopt(this as WebpackRequire, value as Record<string, ModuleFactory>);
		},
	});
}
