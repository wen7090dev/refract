import { describe, expect, it } from 'vitest';
import { cleanText } from '../clear-urls.ts';

describe('ClearURLs', () => {
	it('removes tracking parameters and keeps the rest of the link', () => {
		expect(cleanText('look https://example.com/a?id=4&utm_source=x&utm_medium=y&fbclid=abc')).toBe('look https://example.com/a?id=4');
		expect(cleanText('https://example.com/?utm_campaign=z')).toBe('https://example.com/');
	});

	it('only removes site-specific parameters on those sites', () => {
		expect(cleanText('https://youtu.be/dQw4w9WgXcQ?si=AbCdEf&t=42')).toBe('https://youtu.be/dQw4w9WgXcQ?t=42');
		expect(cleanText('https://x.com/user/status/1?s=20&t=abc')).toBe('https://x.com/user/status/1');
		expect(cleanText('https://example.com/?si=keep&t=keep')).toBe('https://example.com/?si=keep&t=keep');
	});

	it('leaves clean links, punctuation, text and code untouched', () => {
		const untouched = 'see (https://example.com/page?q=1), and `https://a.com/?utm_source=code` plus ```\nhttps://b.com/?fbclid=1\n```';
		expect(cleanText(untouched)).toBe(untouched);
		expect(cleanText('end: https://example.com/?utm_source=a.')).toBe('end: https://example.com/.');
		expect(cleanText('no links here')).toBe('no links here');
	});
});
