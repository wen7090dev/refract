import { findByProps } from '../webpack/modules.ts';

interface ToastStore {
	success(message: string): unknown;
	error(message: string): unknown;
}

export function toast(message: string, type: 'success' | 'error' = 'success'): boolean {
	const store = findByProps<ToastStore>('createToast', 'destroyToast', 'success', 'error');
	store?.[type](message);
	return store !== undefined;
}
