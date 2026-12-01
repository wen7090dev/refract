import { describe, expect, it, vi } from 'vitest';
import { Patcher } from '../src/patcher.ts';

class Store {
	base = 10;
	add(value: number): number {
		return this.base + value;
	}
}

describe('Patcher', () => {
	it('chains before, instead and after hooks', () => {
		const store = new Store();
		const patcher = new Patcher();

		patcher.before('a', store, 'add', (_self, [value]) => [value * 2] as [number]);
		patcher.instead('a', store, 'add', (_self, args, original) => original(...args) + 1);
		patcher.after('a', store, 'add', (_self, _args, result) => result * 100);

		expect(store.add(1)).toBe((10 + 2 + 1) * 100);
	});

	it('restores the original method once every hook is removed', () => {
		const store = new Store();
		const original = store.add;
		const patcher = new Patcher();

		const unpatch = patcher.after('a', store, 'add', () => 0);
		patcher.after('b', store, 'add', () => 1);
		unpatch();
		expect(store.add(1)).toBe(1);

		patcher.unpatchAll('b');
		expect(store.add).toBe(original);
		expect(store.add(1)).toBe(11);
	});

	it('keeps the app running when a hook throws', () => {
		const store = new Store();
		const patcher = new Patcher();
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});

		patcher.after('broken', store, 'add', () => {
			throw new Error('boom');
		});

		expect(store.add(1)).toBe(11);
		expect(error).toHaveBeenCalled();
		error.mockRestore();
	});

	it('refuses to patch something that is not a function', () => {
		const target = { value: 1 } as unknown as Store;
		expect(() => new Patcher().after('a', target, 'add', () => 0)).toThrow(TypeError);
	});
});
