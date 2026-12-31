import type { PatchDefinition } from '../patching/types.ts';
import type { AfterHook, BeforeHook, InsteadHook, MethodKeys, Unpatch } from '../patcher.ts';
import type { ModulesApi } from '../webpack/modules.ts';
import type { FluxerHooks } from './hooks.ts';

export type SettingDefinition =
	| { type: 'boolean'; label: string; description?: string; default: boolean }
	| { type: 'string'; label: string; description?: string; default: string; maxLength?: number }
	| { type: 'number'; label: string; description?: string; default: number; min?: number; max?: number }
	| { type: 'select'; label: string; description?: string; default: string; options: readonly { value: string; label: string }[] };

export type SettingsSchema = Record<string, SettingDefinition>;

export type SettingValue<D extends SettingDefinition> = D['default'];

export type SettingsValues<S extends SettingsSchema> = { [K in keyof S]: SettingValue<S[K]> };

export interface PluginSettings<S extends SettingsSchema> {
	get<K extends keyof S & string>(key: K): SettingsValues<S>[K];
	set<K extends keyof S & string>(key: K, value: SettingsValues<S>[K]): void;
	all(): SettingsValues<S>;
	/** Called after a setting changes, from the settings page or from set(). Returns an unsubscribe function. */
	onChange(listener: (key: keyof S & string) => void): () => void;
}

export interface PluginLogger {
	info(...args: unknown[]): void;
	warn(...args: unknown[]): void;
	error(...args: unknown[]): void;
}

export interface ScopedPatcher {
	before<T extends object, K extends MethodKeys<T>>(target: T, method: K, callback: BeforeHook<T, K>): Unpatch;
	after<T extends object, K extends MethodKeys<T>>(target: T, method: K, callback: AfterHook<T, K>): Unpatch;
	instead<T extends object, K extends MethodKeys<T>>(target: T, method: K, callback: InsteadHook<T, K>): Unpatch;
}

/**
 * What a plugin keeps between restarts. On desktop, files in Refract's data/<plugin id>/ folder; in the
 * browser, JSON values in the browser's storage (no binary files, no folder).
 */
export interface PluginData {
	/** A JSON value saved with write, or null. */
	read(name: string): unknown;
	write(name: string, value: unknown): boolean;
	remove(name: string): void;
	/** Deletes everything the plugin saved. */
	clear(): void;
	/** Binary files and a folder the user can open: desktop only. */
	files: PluginFiles | null;
}

export interface PluginFiles {
	read(name: string): Uint8Array | null;
	write(name: string, bytes: Uint8Array): boolean;
	list(): string[];
	/** Total size in bytes. */
	size(): number;
	openFolder(): void;
}

export interface DialogOptions {
	title: string;
	subtitle?: string;
	body: Node;
	/** Buttons under the body, besides Close. */
	actions?: readonly { label: string; run(close: () => void): void; primary?: boolean }[];
	/** Called once the dialog is closed, however it was closed. */
	onClose?(): void;
}

export interface PluginUi {
	/** A dialog styled like Refract's settings. Returns a function that closes it. */
	openDialog(options: DialogOptions): () => void;
	/** One of Fluxer's own short messages. Returns false when it could not be shown. */
	toast(message: string, type?: 'success' | 'error'): boolean;
}

export interface PluginContext<S extends SettingsSchema = SettingsSchema> {
	id: string;
	logger: PluginLogger;
	settings: PluginSettings<S>;
	patcher: ScopedPatcher;
	modules: ModulesApi;
	data: PluginData;
	ui: PluginUi;
	onStop(cleanup: () => void): void;
}

/** A button on the plugin's card in the settings, shown while the plugin runs. */
export interface PluginAction<S extends SettingsSchema = SettingsSchema> {
	label: string;
	run(context: PluginContext<S>): void | Promise<void>;
}

export interface PluginDefinition<S extends SettingsSchema = SettingsSchema> {
	id: string;
	name: string;
	description: string;
	authors: readonly string[];
	version: string;
	settings?: S;
	/** Preferred over patches: Refract keeps these working when Fluxer changes. */
	hooks?: FluxerHooks<S>;
	patches?: readonly PatchDefinition[];
	actions?: readonly PluginAction<S>[];
	enabledByDefault?: boolean;
	/** Part of Refract itself: always on and not listed in the plugin settings. */
	required?: boolean;
	start?(context: PluginContext<S>): void | Promise<void>;
	stop?(context: PluginContext<S>): void;
}

export type Plugin = PluginDefinition & Record<string, unknown>;

export function definePlugin<S extends SettingsSchema, P extends PluginDefinition<S>>(plugin: P & PluginDefinition<S>): P {
	return plugin;
}
