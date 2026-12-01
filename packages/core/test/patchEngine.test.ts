import { describe, expect, it } from 'vitest';
import { expandPattern, findBlockEnd, moduleAt, patchChunk } from '../src/patching/patchEngine.ts';
import type { PluginPatch } from '../src/patching/types.ts';

const chunk =
	'(globalThis.rspackChunkfluxer_app||=[]).push([[42],{' +
	'111(e,t,n){n.d(t,{A:()=>r});let r={label:"a}b",tpl:`x${1+{a:1}.a}y`};},' +
	'222(e,t,n){let a={handleReply:t=>{ep(e,{mention:!t?.shiftKey&&!e.isCurrentUserAuthor()}),s?.()}};},' +
	'333(e,t,n){let b={handleReply:t=>{other()}};}' +
	'}]);';

describe('expandPattern', () => {
	it('turns \\i into an identifier matcher', () => {
		expect(expandPattern(/(\i)=>\i/).test('$a_1=>b')).toBe(true);
	});

	it('escapes plain strings', () => {
		expect(expandPattern('a.b(c)').test('a.b(c)')).toBe(true);
		expect(expandPattern('a.b').test('axb')).toBe(false);
	});
});

describe('module boundaries', () => {
	it('skips braces inside strings and template literals', () => {
		const start = chunk.indexOf('111(e,t,n){') + '111(e,t,n)'.length;
		const end = findBlockEnd(chunk, start);
		expect(chunk.slice(start, end + 1).endsWith('.a}y`};}')).toBe(true);
	});

	it('finds the module that contains an index', () => {
		const span = moduleAt(chunk, chunk.indexOf('mention'));
		expect(span?.id).toBe('222');
		expect(chunk.slice(span!.start, span!.end)).toContain('handleReply');
		expect(chunk.slice(span!.start, span!.end)).not.toContain('other()');
	});
});

describe('patchChunk', () => {
	const noReplyPing: PluginPatch = {
		pluginId: 'no-reply-ping',
		find: 'handleReply:',
		replacement: {
			match: /(handleReply:(\i)=>\{\i\(\i,\{mention:)!\2\?\.shiftKey/,
			replace: '$1$self.shouldMention(!!$2?.shiftKey)',
		},
	};

	it('rewrites only the matching module and resolves $self', () => {
		const { source, reports } = patchChunk(chunk, [noReplyPing]);
		expect(source).toContain(
			'mention:globalThis.Refract.plugins.self("no-reply-ping").shouldMention(!!t?.shiftKey)&&!e.isCurrentUserAuthor()',
		);
		expect(source).toContain('333(e,t,n){let b={handleReply:t=>{other()}};}');
		expect(reports).toEqual([{ pluginId: 'no-reply-ping', find: 'handleReply:', status: 'applied' }]);
	});

	it('reports a patch that no longer matches', () => {
		const stale: PluginPatch = { ...noReplyPing, replacement: { match: /mention:false/, replace: '' } };
		const { source, reports } = patchChunk(chunk, [stale]);
		expect(source).toBe(chunk);
		expect(reports[0]?.status).toBe('no-effect');
	});

	it('reports nothing when the find string is absent', () => {
		expect(patchChunk(chunk, [{ ...noReplyPing, find: 'nowhere' }]).reports).toEqual([]);
	});

	it('patches every match when "all" is set', () => {
		const patch: PluginPatch = { pluginId: 'p', find: 'handleReply:', all: true, replacement: { match: 'handleReply:', replace: 'onReply:' } };
		const { source, reports } = patchChunk(chunk, [patch]);
		expect(source.match(/onReply:/g)).toHaveLength(2);
		expect(reports).toHaveLength(2);
	});

	it('leaves the module untouched when only some replacements match', () => {
		const patch: PluginPatch = {
			pluginId: 'p',
			find: 'other()',
			replacement: [
				{ match: 'other()', replace: 'changed()' },
				{ match: 'missing', replace: 'x' },
			],
		};
		const { source, reports } = patchChunk(chunk, [patch]);
		expect(source).toBe(chunk);
		expect(reports[0]).toMatchObject({ status: 'no-effect', error: 'replacement #1 did not match' });
	});

	it('supports function replacers with capture groups', () => {
		const patch: PluginPatch = {
			pluginId: 'p',
			find: 'other()',
			replacement: { match: /(other)\(\)/, replace: (_match, name) => `${name}Patched()` },
		};
		expect(patchChunk(chunk, [patch]).source).toContain('otherPatched()');
	});
});
