import { describe, expect, it } from 'vitest';
import { isValidSetting, resolveSettings } from '../src/plugins/settings.ts';
import type { SettingsSchema } from '../src/plugins/types.ts';

const schema = {
	enabled: { type: 'boolean', label: 'Enabled', default: true },
	volume: { type: 'number', label: 'Volume', default: 50, min: 0, max: 100 },
	mode: {
		type: 'select',
		label: 'Mode',
		default: 'a',
		options: [
			{ value: 'a', label: 'A' },
			{ value: 'b', label: 'B' },
		],
	},
	note: { type: 'string', label: 'Note', default: '', maxLength: 5 },
} satisfies SettingsSchema;

describe('settings', () => {
	it('keeps valid stored values and falls back for the rest', () => {
		const values = resolveSettings(schema, { enabled: false, volume: 500, mode: 'c', note: 'hey', extra: 1 });
		expect(values).toEqual({ enabled: false, volume: 50, mode: 'a', note: 'hey' });
	});

	it('validates each type', () => {
		expect(isValidSetting(schema.volume, Number.NaN)).toBe(false);
		expect(isValidSetting(schema.note, 'too long')).toBe(false);
		expect(isValidSetting(schema.mode, 'b')).toBe(true);
		expect(isValidSetting(schema.enabled, 'true')).toBe(false);
	});
});
