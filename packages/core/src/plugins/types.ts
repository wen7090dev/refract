import type { PatchDefinition } from '../patching/types.ts';
import type { AfterHook, BeforeHook, InsteadHook, MethodKeys, Unpatch } from '../patcher.ts';
import type { ModulesApi } from '../webpack/modules.ts';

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

export interface PluginContext<S extends SettingsSchema = SettingsSchema> {
	id: string;
	logger: PluginLogger;
	settings: PluginSettings<S>;
	patcher: ScopedPatcher;
	modules: ModulesApi;
	onStop(cleanup: () => void): void;
}

export interface PluginDefinition<S extends SettingsSchema = SettingsSchema> {
	id: string;
	name: string;
	description: string;
	authors: readonly string[];
	version: string;
	settings?: S;
	patches?: readonly PatchDefinition[];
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
