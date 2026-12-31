// Loads the locally installed Fluxer renderer in headless Chrome, with and without Refract,
// under the same CSP as the desktop app, and prints what each run looks like.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { bundledRendererDir, findResourcesDir } from '../packages/desktop/src/paths.ts';

const CHROME_CANDIDATES = [
	process.env.CHROME_PATH,
	'C:/Program Files/Google/Chrome/Application/chrome.exe',
	'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
	'/usr/bin/google-chrome',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter((path): path is string => typeof path === 'string');

const TYPES: Record<string, string> = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.wasm': 'application/wasm',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
};

const root = resolve(import.meta.dirname, '..');
const resources = findResourcesDir('stable');
const chrome = CHROME_CANDIDATES.find((path) => existsSync(path));
if (!resources || !chrome) {
	console.error('Needs a local Fluxer desktop install and Chrome/Edge (set CHROME_PATH).');
	process.exit(1);
}
const rendererDir = bundledRendererDir(resources);
// Same order as the extension and the desktop preload: the core first, then each plugin.
const refractFiles = new Map<string, string>([
	['renderer.js', join(root, 'dist', 'renderer.js')],
	...readdirSync(join(root, 'dist', 'plugins')).map((name): [string, string] => [name, join(root, 'dist', 'plugins', name)]),
]);

// Every plugin on: a smoke test should notice one that breaks Fluxer or fails to start.
const everyPlugin = Object.fromEntries([...refractFiles.keys()].filter((name) => name !== 'renderer.js').map((name) => [name.replace(/\.js$/, ''), true]));

function serve(withRefract: boolean): Promise<Server> {
	const nonce = 'refractsmoke';
	const server = createServer((request, response) => {
		const url = new URL(request.url ?? '/', 'http://localhost');
		if (url.pathname.startsWith('/__refract/')) {
			const file = refractFiles.get(url.pathname.slice('/__refract/'.length));
			response.writeHead(file ? 200 : 404, { 'content-type': 'text/javascript' });
			response.end(file ? readFileSync(file) : '');
			return;
		}
		const relative = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
		let file = join(rendererDir, relative);
		if (!file.startsWith(rendererDir) || !existsSync(file) || extname(file) === '') file = join(rendererDir, 'index.html');

		let body: Buffer | string = readFileSync(file);
		const headers: Record<string, string> = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' };
		if (file.endsWith('index.html')) {
			const inject = withRefract
				? [...refractFiles.keys()].map((name) => `<script nonce="${nonce}" src="/__refract/${name}"></script>`).join('')
				: '';
			body = body.toString('utf8').replaceAll('{{CSP_NONCE_PLACEHOLDER}}', nonce).replace('<head>', `<head>${inject}`);
			headers['content-security-policy'] =
				`default-src 'self'; script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:`;
		}
		response.writeHead(200, headers);
		response.end(body);
	});
	return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

interface CdpMessage {
	id?: number;
	method?: string;
	params?: Record<string, unknown>;
	result?: { result?: { value?: unknown } };
}

async function run(withRefract: boolean): Promise<Record<string, unknown>> {
	const server = await serve(withRefract);
	const port = (server.address() as { port: number }).port;
	const profile = mkdtempSync(join(tmpdir(), 'refract-smoke-'));
	const debugPort = 9300 + Math.floor(Math.random() * 500);
	const browser = spawn(chrome!, ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank']);

	try {
		let targets: Array<{ type: string; webSocketDebuggerUrl: string }> = [];
		for (let attempt = 0; attempt < 50 && targets.length === 0; attempt++) {
			await new Promise((r) => setTimeout(r, 200));
			targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json(), () => []);
			targets = targets.filter((t) => t.type === 'page');
		}
		const socket = new WebSocket(targets[0]!.webSocketDebuggerUrl);
		await new Promise((r) => socket.addEventListener('open', r, { once: true }));

		const problems: string[] = [];
		const pending = new Map<number, (message: CdpMessage) => void>();
		let nextId = 1;
		socket.addEventListener('message', (event) => {
			const message = JSON.parse(String(event.data)) as CdpMessage;
			if (message.id !== undefined) pending.get(message.id)?.(message);
			if (message.method === 'Runtime.exceptionThrown') {
				const details = message.params?.exceptionDetails as { exception?: { description?: string }; text?: string };
				problems.push(`exception: ${(details.exception?.description ?? details.text ?? '').split('\n')[0]}`);
			}
			if (message.method === 'Log.entryAdded') {
				const entry = message.params?.entry as { level: string; text: string };
				if (entry.level === 'error') problems.push(`log: ${entry.text.slice(0, 160)}`);
			}
		});
		const send = (method: string, params: Record<string, unknown> = {}): Promise<CdpMessage> => {
			const id = nextId++;
			socket.send(JSON.stringify({ id, method, params }));
			return new Promise((r) => pending.set(id, r));
		};

		await send('Runtime.enable');
		await send('Log.enable');
		await send('Page.enable');
		await send('Page.addScriptToEvaluateOnNewDocument', {
			source: `localStorage.setItem('refract:v1:plugins', ${JSON.stringify(JSON.stringify(everyPlugin))});`,
		});
		await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
		await new Promise((r) => setTimeout(r, 10_000));

		const evaluation = await send('Runtime.evaluate', {
			returnByValue: true,
			awaitPromise: true,
			expression: `(async () => {
				const R = globalThis.Refract;
				const index = R ? await R.modules.ready() : null;
				const path = 'fluxer_app/src/features/channel/components/MessageActionUtils.tsx';
				return {
					refract: R?.version ?? null,
					moduleMap: index?.version ?? null,
					webpackCaptured: R ? R.modules.require(index?.entry('npm/react/index.js')?.id ?? -1) !== undefined : null,
					reactFound: R ? typeof R.modules.findByProps('createElement', 'useState') : null,
					plugins: R?.plugins.list().map((s) => ({ id: s.plugin.id, enabled: s.enabled, running: s.running, broken: s.broken, error: s.error, reports: s.reports.map((r) => r.status + ' ' + r.find) })) ?? null,
					patchedInPage: R ? R.modules.findByCode('.reply(!!') !== undefined : null,
					targetModuleLoaded: R ? R.modules.byPath(path) !== undefined : null,
					rootChildren: document.querySelector('#root, [data-fluxer-root], body')?.childElementCount ?? 0,
					bodyText: document.body?.innerText.slice(0, 80).replace(/\\s+/g, ' ') ?? '',
				};
			})()`,
		});
		socket.close();
		return { ...((evaluation.result?.result?.value as Record<string, unknown>) ?? {}), problems: problems.slice(0, 12) };
	} finally {
		browser.kill();
		server.close();
		await new Promise((r) => setTimeout(r, 500));
		rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
	}
}

console.log('--- without Refract');
console.dir(await run(false), { depth: 5 });
console.log('--- with Refract');
console.dir(await run(true), { depth: 5 });
