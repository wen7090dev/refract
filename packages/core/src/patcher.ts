type AnyFunction = (...args: never[]) => unknown;
type Params<F> = F extends (...args: infer A) => unknown ? A : never;
type Return<F> = F extends (...args: never[]) => infer R ? R : never;

export type MethodKeys<T> = { [K in keyof T]: T[K] extends AnyFunction ? K : never }[keyof T] & (string | symbol);
export type BeforeHook<T, K extends keyof T> = (self: T, args: Params<T[K]>) => Params<T[K]> | void;
export type AfterHook<T, K extends keyof T> = (self: T, args: Params<T[K]>, result: Return<T[K]>) => Return<T[K]> | void;
export type InsteadHook<T, K extends keyof T> = (
	self: T,
	args: Params<T[K]>,
	original: (...args: Params<T[K]>) => Return<T[K]>,
) => Return<T[K]>;

export type Unpatch = () => void;

interface Hook {
	kind: 'before' | 'after' | 'instead';
	owner: string;
	callback: (...args: never[]) => unknown;
}

interface PatchedMethod {
	original: (...args: unknown[]) => unknown;
	hooks: Hook[];
}

const PATCHED = Symbol('refract.patched');

type Wrapper = ((...args: unknown[]) => unknown) & { [PATCHED]?: PatchedMethod };

export class Patcher {
	private readonly unpatchers = new Map<string, Set<Unpatch>>();

	before<T extends object, K extends MethodKeys<T>>(owner: string, target: T, method: K, callback: BeforeHook<T, K>): Unpatch {
		return this.add(owner, target, method, { kind: 'before', owner, callback: callback as Hook['callback'] });
	}

	after<T extends object, K extends MethodKeys<T>>(owner: string, target: T, method: K, callback: AfterHook<T, K>): Unpatch {
		return this.add(owner, target, method, { kind: 'after', owner, callback: callback as Hook['callback'] });
	}

	instead<T extends object, K extends MethodKeys<T>>(owner: string, target: T, method: K, callback: InsteadHook<T, K>): Unpatch {
		return this.add(owner, target, method, { kind: 'instead', owner, callback: callback as Hook['callback'] });
	}

	unpatchAll(owner: string): void {
		const set = this.unpatchers.get(owner);
		if (!set) return;
		for (const unpatch of [...set].reverse()) unpatch();
		this.unpatchers.delete(owner);
	}

	private add(owner: string, target: object, method: string | symbol, hook: Hook): Unpatch {
		const record = target as Record<string | symbol, unknown>;
		const current = record[method];
		if (typeof current !== 'function') {
			throw new TypeError(`Cannot patch ${String(method)}: not a function`);
		}

		let wrapper = current as Wrapper;
		if (!wrapper[PATCHED]) {
			wrapper = createWrapper(current as (...args: unknown[]) => unknown);
			record[method] = wrapper;
		}
		const state = wrapper[PATCHED]!;
		state.hooks.push(hook);

		let done = false;
		const unpatch = (): void => {
			if (done) return;
			done = true;
			state.hooks.splice(state.hooks.indexOf(hook), 1);
			if (state.hooks.length === 0 && record[method] === wrapper) {
				record[method] = state.original;
			}
			this.unpatchers.get(owner)?.delete(unpatch);
		};

		if (!this.unpatchers.has(owner)) this.unpatchers.set(owner, new Set());
		this.unpatchers.get(owner)!.add(unpatch);
		return unpatch;
	}
}

function createWrapper(original: (...args: unknown[]) => unknown): Wrapper {
	const state: PatchedMethod = { original, hooks: [] };

	const wrapper: Wrapper = function (this: unknown, ...incoming: unknown[]) {
		let args = incoming;
		const hooks = [...state.hooks];

		for (const hook of hooks) {
			if (hook.kind !== 'before') continue;
			const replaced = safeCall(hook, this, args);
			if (Array.isArray(replaced)) args = replaced;
		}

		let call = (...callArgs: unknown[]): unknown => state.original.apply(this, callArgs);
		for (const hook of hooks) {
			if (hook.kind !== 'instead') continue;
			const next = call;
			call = (...callArgs: unknown[]) => (hook.callback as (...a: unknown[]) => unknown)(this, callArgs, next);
		}
		let result = call(...args);

		for (const hook of hooks) {
			if (hook.kind !== 'after') continue;
			const replaced = safeCall(hook, this, args, result);
			if (replaced !== undefined) result = replaced;
		}
		return result;
	};

	wrapper[PATCHED] = state;
	Object.defineProperty(wrapper, 'name', { value: original.name });
	wrapper.toString = () => original.toString();
	return wrapper;
}

function safeCall(hook: Hook, self: unknown, ...rest: unknown[]): unknown {
	try {
		return (hook.callback as (...a: unknown[]) => unknown)(self, ...rest);
	} catch (error) {
		console.error(`[Refract] ${hook.kind} hook from "${hook.owner}" threw`, error);
		return undefined;
	}
}
