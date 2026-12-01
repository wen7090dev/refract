export interface ModuleMapEntry {
	/** Missing when rspack inlined the module into another one, see concatenatedInto. */
	id?: number;
	concatenatedInto?: number;
	chunkIds?: number[];
	files?: string[];
	exportMap?: Record<string, string>;
}

export interface ModuleMap {
	build: { version: string; channel: string; desktopRenderer: boolean };
	chunkLoadingGlobal: string;
	modules: Record<string, ModuleMapEntry>;
}

function isModuleMap(value: unknown): value is ModuleMap {
	if (value === null || typeof value !== 'object') return false;
	const candidate = value as Partial<ModuleMap>;
	return (
		typeof candidate.build?.version === 'string' &&
		candidate.modules !== null &&
		typeof candidate.modules === 'object'
	);
}

export function parseModuleMap(raw: unknown): ModuleMap {
	if (!isModuleMap(raw)) throw new Error('module-map.json has an unexpected shape');
	return raw;
}

export class ModuleIndex {
	readonly map: ModuleMap;
	private readonly byId = new Map<string, string>();

	constructor(map: ModuleMap) {
		this.map = map;
		for (const [path, entry] of Object.entries(map.modules)) {
			if (entry.id !== undefined) this.byId.set(String(entry.id), path);
		}
	}

	get version(): string {
		return this.map.build.version;
	}

	entry(path: string): ModuleMapEntry | undefined {
		return this.map.modules[path];
	}

	pathOf(id: string | number): string | undefined {
		return this.byId.get(String(id));
	}

	exportKey(path: string, name: string): string | undefined {
		return this.map.modules[path]?.exportMap?.[name];
	}

	search(pattern: RegExp): string[] {
		return Object.keys(this.map.modules).filter((path) => pattern.test(path));
	}
}

let index: ModuleIndex | null = null;
let pending: Promise<ModuleIndex | null> | null = null;

export function loadModuleIndex(url = '/module-map.json'): Promise<ModuleIndex | null> {
	pending ??= fetch(url, { credentials: 'same-origin' })
		.then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
		.then((raw: unknown) => {
			index = new ModuleIndex(parseModuleMap(raw));
			return index;
		})
		.catch((error: unknown) => {
			console.warn('[Refract] module-map.json unavailable, falling back to code search', error);
			return null;
		});
	return pending;
}

export function moduleIndex(): ModuleIndex | null {
	return index;
}
