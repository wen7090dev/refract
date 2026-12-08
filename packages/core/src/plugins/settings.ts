import { isRecord, readJson, writeJson } from '../storage.ts';
import type { PluginSettings, SettingDefinition, SettingsSchema, SettingsValues } from './types.ts';

export function isValidSetting(definition: SettingDefinition, value: unknown): boolean {
	switch (definition.type) {
		case 'boolean':
			return typeof value === 'boolean';
		case 'string':
			return typeof value === 'string' && value.length <= (definition.maxLength ?? 2000);
		case 'number':
			return (
				typeof value === 'number' &&
				Number.isFinite(value) &&
				value >= (definition.min ?? -Infinity) &&
				value <= (definition.max ?? Infinity)
			);
		case 'select':
			return typeof value === 'string' && definition.options.some((option) => option.value === value);
	}
}

export function resolveSettings<S extends SettingsSchema>(schema: S, stored: Record<string, unknown>): SettingsValues<S> {
	const values: Record<string, unknown> = {};
	for (const [key, definition] of Object.entries(schema)) {
		values[key] = isValidSetting(definition, stored[key]) ? stored[key] : definition.default;
	}
	return values as SettingsValues<S>;
}

export function createSettings<S extends SettingsSchema>(
	pluginId: string,
	schema: S,
	onChange: (key: string) => void = () => {},
): PluginSettings<S> {
	const storageKey = `settings:${pluginId}`;
	let values = resolveSettings(schema, readJson(storageKey, isRecord, {}));
	const listeners = new Set<(key: keyof S & string) => void>();

	return {
		get: (key) => values[key],
		set: (key, value) => {
			const definition = schema[key];
			if (!definition || !isValidSetting(definition, value)) {
				throw new TypeError(`Invalid value for ${pluginId}.${key}`);
			}
			values = { ...values, [key]: value };
			writeJson(storageKey, values);
			onChange(key);
			for (const listener of listeners) {
				try {
					listener(key);
				} catch (error) {
					console.error(`[Refract:${pluginId}] settings listener threw`, error);
				}
			}
		},
		all: () => ({ ...values }),
		onChange: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}
