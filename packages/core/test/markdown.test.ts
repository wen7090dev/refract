import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from '../src/ui/markdown.ts';

describe('parseInline', () => {
	it('reads bold, code and links', () => {
		expect(parseInline('**New**: `ReadAll` plugin, see [docs](https://example.com/a)')).toEqual([
			{ type: 'bold', text: 'New' },
			{ type: 'text', text: ': ' },
			{ type: 'code', text: 'ReadAll' },
			{ type: 'text', text: ' plugin, see ' },
			{ type: 'link', text: 'docs', href: 'https://example.com/a' },
		]);
	});

	it('shortens GitHub URLs and leaves trailing punctuation out of links', () => {
		expect(parseInline('in https://github.com/o/r/pull/12.')).toEqual([
			{ type: 'text', text: 'in ' },
			{ type: 'link', text: '#12', href: 'https://github.com/o/r/pull/12' },
			{ type: 'text', text: '.' },
		]);
		expect(parseInline('https://github.com/o/r/compare/v0.2.0...v0.3.0')[0]).toEqual({
			type: 'link',
			text: 'v0.2.0...v0.3.0',
			href: 'https://github.com/o/r/compare/v0.2.0...v0.3.0',
		});
	});

	it('never turns other schemes into links', () => {
		expect(parseInline('[x](javascript:alert(1)) http://plain.example')).toEqual([{ type: 'text', text: '[x](javascript:alert(1)) http://plain.example' }]);
	});
});

describe('parseMarkdown', () => {
	it('splits GitHub generated notes into headings, lists and paragraphs', () => {
		const blocks = parseMarkdown("## What's Changed\r\n* feat: icons by @me\r\n* fix: update\r\n\r\n**Full Changelog**: https://github.com/o/r/compare/a...b");
		expect(blocks.map((block) => block.type)).toEqual(['heading', 'list', 'paragraph']);
		expect(blocks[1]).toEqual({
			type: 'list',
			items: [[{ type: 'text', text: 'feat: icons by @me' }], [{ type: 'text', text: 'fix: update' }]],
		});
	});

	it('joins wrapped lines', () => {
		expect(parseMarkdown('one\ntwo')).toEqual([{ type: 'paragraph', content: [{ type: 'text', text: 'one two' }] }]);
	});
});
