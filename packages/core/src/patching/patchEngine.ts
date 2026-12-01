import type { PatchReport, PluginPatch, Replacement } from './types.ts';

const IDENTIFIER = String.raw`(?:[A-Za-z_$][\w$]*)`;
const MODULE_HEADER = /(?:^|[,{])\s*(\d+)\s*\([\w$]*(?:,[\w$]*){0,2}\)\s*\{/g;

export function expandPattern(pattern: RegExp | string): RegExp {
	if (typeof pattern === 'string') {
		return new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	}
	return new RegExp(pattern.source.replaceAll(String.raw`\i`, IDENTIFIER), pattern.flags);
}

export function selfReference(pluginId: string): string {
	return `globalThis.Refract.plugins.self(${JSON.stringify(pluginId)})`;
}

function matchesFind(text: string, find: string | RegExp): number {
	if (typeof find === 'string') return text.indexOf(find);
	return text.search(expandPattern(find));
}

export interface ModuleSpan {
	id: string;
	start: number;
	end: number;
}

// Skips strings, template literals and comments. Regex literals are not handled,
// which is fine in practice because minified rspack output rarely has braces in them.
export function findBlockEnd(text: string, openBrace: number): number {
	let depth = 0;
	let i = openBrace;
	const templateDepths: number[] = [];

	while (i < text.length) {
		const ch = text[i];

		if (ch === '"' || ch === "'") {
			i++;
			while (i < text.length && text[i] !== ch) {
				if (text[i] === '\\') i++;
				i++;
			}
		} else if (ch === '`') {
			i++;
			while (i < text.length && text[i] !== '`') {
				if (text[i] === '\\') {
					i++;
				} else if (text[i] === '$' && text[i + 1] === '{') {
					templateDepths.push(depth);
					depth++;
					i++;
					break;
				}
				i++;
			}
		} else if (ch === '/' && text[i + 1] === '/') {
			i = text.indexOf('\n', i);
			if (i === -1) return -1;
		} else if (ch === '/' && text[i + 1] === '*') {
			i = text.indexOf('*/', i + 2) + 1;
			if (i === 0) return -1;
		} else if (ch === '{') {
			depth++;
		} else if (ch === '}') {
			depth--;
			if (depth === 0) return i;
			if (templateDepths.at(-1) === depth) {
				templateDepths.pop();
				i++;
				while (i < text.length && text[i] !== '`') {
					if (text[i] === '\\') {
						i++;
					} else if (text[i] === '$' && text[i + 1] === '{') {
						templateDepths.push(depth);
						depth++;
						i++;
						break;
					}
					i++;
				}
			}
		}
		i++;
	}
	return -1;
}

export function moduleAt(text: string, index: number): ModuleSpan | null {
	let header: RegExpExecArray | null = null;
	MODULE_HEADER.lastIndex = 0;
	for (let m = MODULE_HEADER.exec(text); m !== null && m.index <= index; m = MODULE_HEADER.exec(text)) {
		header = m;
	}
	if (header === null || header[1] === undefined) return null;

	const open = header.index + header[0].length - 1;
	const end = findBlockEnd(text, open);
	if (end === -1 || end < index) return null;
	return { id: header[1], start: open, end: end + 1 };
}

function applyReplacement(source: string, replacement: Replacement, pluginId: string): string {
	const pattern = expandPattern(replacement.match);
	const self = selfReference(pluginId);

	if (typeof replacement.replace === 'string') {
		const replaceWith = replacement.replace.replaceAll('$self', self);
		return source.replace(pattern, replaceWith);
	}
	const replacer = replacement.replace;
	return source.replace(pattern, (...args: unknown[]) => {
		const groupCount = args.findIndex((arg) => typeof arg === 'number') - 1;
		const match = String(args[0]);
		const groups = args.slice(1, 1 + groupCount).map((g) => (g === undefined ? '' : String(g)));
		return replacer(match, ...groups).replaceAll('$self', self);
	});
}

function toList(replacement: Replacement | readonly Replacement[]): readonly Replacement[] {
	return Array.isArray(replacement) ? replacement : [replacement as Replacement];
}

export interface ChunkPatchResult {
	source: string;
	reports: PatchReport[];
}

export function patchChunk(chunk: string, patches: readonly PluginPatch[]): ChunkPatchResult {
	let source = chunk;
	const reports: PatchReport[] = [];

	for (const patch of patches) {
		const findLabel = String(patch.find);
		let searchFrom = 0;

		while (true) {
			const relative = matchesFind(source.slice(searchFrom), patch.find);
			if (relative === -1) break;
			const at = searchFrom + relative;
			const span = moduleAt(source, at);
			const start = span?.start ?? at;
			const end = span?.end ?? source.length;

			try {
				const before = source.slice(start, end);
				let after = before;
				const missed: number[] = [];
				toList(patch.replacement).forEach((replacement, index) => {
					const next = applyReplacement(after, replacement, patch.pluginId);
					if (next === after) missed.push(index);
					after = next;
				});
				// All or nothing: a half-applied patch is more likely to break Fluxer than to help.
				if (missed.length > 0) {
					const error = `replacement #${missed.join(', #')} did not match`;
					reports.push({ pluginId: patch.pluginId, find: findLabel, status: 'no-effect', error });
					searchFrom = end;
				} else {
					source = source.slice(0, start) + after + source.slice(end);
					reports.push({ pluginId: patch.pluginId, find: findLabel, status: 'applied' });
					searchFrom = start + after.length;
				}
			} catch (error) {
				reports.push({ pluginId: patch.pluginId, find: findLabel, status: 'error', error: String(error) });
				searchFrom = end;
			}

			if (!patch.all) break;
		}
	}

	return { source, reports };
}
