import { describe, expect, it } from 'vitest';
import { usernameLabel } from '../show-me-your-name.ts';

describe('ShowMeYourName', () => {
	it('adds the username only when it differs from the nickname', () => {
		expect(usernameLabel('Wen', 'wen7090', 'at', false)).toBe('@wen7090');
		expect(usernameLabel('Wen', 'wen7090', 'parens', false)).toBe('(wen7090)');
		expect(usernameLabel('Larper', 'larper', 'at', false)).toBeNull();
		expect(usernameLabel('Larper', 'larper', 'at', true)).toBe('@larper');
		expect(usernameLabel('Someone', ' ', 'at', true)).toBeNull();
	});
});
