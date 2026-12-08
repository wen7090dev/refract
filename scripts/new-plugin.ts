// Creates a plugin from a template.
//   pnpm new-plugin <id>                 plugins/<id>.ts and its test, shipped with Refract
//   pnpm new-plugin <id> --standalone    <id>.js straight in the Refract plugins folder, for your own use
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { dataDir } from '../packages/desktop/src/paths.ts';

const ID_PATTERN = /^[a-z][a-z0-9-]{1,40}$/;

export function pluginName(id: string): string {
	return id
		.split('-')
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join('');
}

export function repoTemplate(id: string, name: string): string {
	return `import { definePlugin } from '../packages/core/src/plugins/types.ts';

const settings = {
	greeting: { type: 'string', label: 'Greeting', default: 'Hello', maxLength: 80 },
} as const;

export function greet(greeting: string, page: string): string {
	return \`\${greeting}, you are on \${page}\`;
}

export default definePlugin({
	id: '${id}',
	name: '${name}',
	description: 'Describe what ${name} does in one sentence.',
	authors: ['Refract contributors'],
	version: '1.0.0',
	settings,

	start({ logger, settings: values, onStop }) {
		let last = '';
		const timer = setInterval(() => {
			if (location.pathname === last) return;
			last = location.pathname;
			logger.info(greet(values.get('greeting'), last));
		}, 1000);
		onStop(() => clearInterval(timer));
	},
});
`;
}

export function testTemplate(id: string, name: string): string {
	return `import { describe, expect, it } from 'vitest';
import { greet } from '../${id}.ts';

describe('${name}', () => {
	it('greets with the page', () => {
		expect(greet('Hello', '/channels/@me')).toBe('Hello, you are on /channels/@me');
	});
});
`;
}

export function standaloneTemplate(id: string, name: string): string {
	return `// ${name}: a Refract plugin in a single file. Edit it, then reload Fluxer (Ctrl+R).
// Plugin API: https://github.com/wen7090dev/refract#plugin-api
Refract.plugins.register(
	Refract.definePlugin({
		id: '${id}',
		name: '${name}',
		description: 'Describe what ${name} does in one sentence.',
		authors: ['you'],
		version: '1.0.0',
		settings: {
			greeting: { type: 'string', label: 'Greeting', default: 'Hello', maxLength: 80 },
		},

		start({ logger, settings, onStop }) {
			let last = '';
			const timer = setInterval(() => {
				if (location.pathname === last) return;
				last = location.pathname;
				logger.info(\`\${settings.get('greeting')}, you are on \${last}\`);
			}, 1000);
			onStop(() => clearInterval(timer));
		},
	}),
);
`;
}

function create(path: string, content: string): void {
	if (existsSync(path)) throw new Error(`${path} already exists`);
	writeFileSync(path, content);
	console.log(`created ${path}`);
}

if (import.meta.main) {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: { standalone: { type: 'boolean', default: false }, name: { type: 'string' } },
	});
	const id = positionals[0] ?? '';
	if (!ID_PATTERN.test(id)) {
		console.error('Usage: pnpm new-plugin <id> [--name Name] [--standalone]');
		console.error('The id uses lowercase letters, digits and dashes, and starts with a letter (e.g. "quick-react").');
		process.exit(1);
	}
	const name = values.name ?? pluginName(id);

	if (values.standalone) {
		const folder = join(dataDir(), 'plugins');
		mkdirSync(folder, { recursive: true });
		create(join(folder, `${id}.js`), standaloneTemplate(id, name));
		console.log('Reload Fluxer, then turn it on in User settings → Refract.');
	} else {
		const root = resolve(import.meta.dirname, '..');
		create(join(root, 'plugins', `${id}.ts`), repoTemplate(id, name));
		create(join(root, 'plugins', 'test', `${id}.test.ts`), testTemplate(id, name));
		console.log('Next: "pnpm dev" rebuilds and reloads Fluxer as you edit. Add a "module" to every patch for "pnpm verify-patches".');
	}
}
