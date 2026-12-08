// Development loop for the desktop app: rebuilds on every change, copies the build into the Refract
// install that Fluxer loads, and reloads Fluxer when it runs with --remote-debugging-port.
//   pnpm dev [--port 9339]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, watch } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { dataDir } from '../packages/desktop/src/paths.ts';

const { values } = parseArgs({ options: { port: { type: 'string', default: '9339' } } });
const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const target = dataDir();
const RENDERER_FILES = ['preload.js', 'renderer.js'];

function build(): boolean {
	const result = spawnSync(process.execPath, [join(root, 'scripts', 'build.ts'), '--dev'], { cwd: root, stdio: 'inherit' });
	return result.status === 0;
}

function copyBuild(): string[] {
	const copied: string[] = [];
	mkdirSync(join(target, 'desktop'), { recursive: true });
	mkdirSync(join(target, 'plugins'), { recursive: true });
	for (const name of RENDERER_FILES) {
		copyFileSync(join(dist, 'desktop', name), join(target, 'desktop', name));
		copied.push(`desktop/${name}`);
	}
	for (const name of readdirSync(join(dist, 'plugins')).filter((file) => file.endsWith('.js'))) {
		copyFileSync(join(dist, 'plugins', name), join(target, 'plugins', name));
		copied.push(`plugins/${name}`);
	}
	return copied;
}

async function reloadFluxer(): Promise<string> {
	let targets: Array<{ type: string; webSocketDebuggerUrl?: string }>;
	try {
		targets = (await (await fetch(`http://127.0.0.1:${values.port}/json/list`, { signal: AbortSignal.timeout(1500) })).json()) as typeof targets;
	} catch {
		return `Fluxer is not running with --remote-debugging-port=${values.port}: press Ctrl+R in Fluxer to reload.`;
	}
	const page = targets.find((candidate) => candidate.type === 'page' && candidate.webSocketDebuggerUrl);
	if (!page?.webSocketDebuggerUrl) return 'No Fluxer window found: press Ctrl+R in Fluxer to reload.';

	const socket = new WebSocket(page.webSocketDebuggerUrl);
	await new Promise((done, fail) => {
		socket.addEventListener('open', done, { once: true });
		socket.addEventListener('error', fail, { once: true });
	});
	socket.send(JSON.stringify({ id: 1, method: 'Page.reload', params: { ignoreCache: true } }));
	await new Promise((done) => setTimeout(done, 200));
	socket.close();
	return 'Fluxer reloaded.';
}

if (!existsSync(join(target, 'desktop', 'main.js'))) {
	console.error(`Refract is not installed in ${target}. Run "pnpm build" and "pnpm desktop install" once first.`);
	process.exit(1);
}

let running = false;
let again = false;

async function cycle(reason: string): Promise<void> {
	if (running) {
		again = true;
		return;
	}
	running = true;
	console.log(`\n[dev] ${reason}`);
	if (build()) {
		const copied = copyBuild();
		console.log(`[dev] copied ${copied.length} files to ${target}`);
		console.log(`[dev] ${await reloadFluxer()}`);
	} else {
		console.log('[dev] build failed, Fluxer was left as it was');
	}
	running = false;
	if (again) {
		again = false;
		await cycle('changes made during the build');
	}
}

let timer: ReturnType<typeof setTimeout> | null = null;
for (const directory of ['packages/core/src', 'packages/desktop/src', 'plugins']) {
	watch(join(root, directory), { recursive: true }, (_event, file) => {
		if (!file || !file.endsWith('.ts') || file.includes('test')) return;
		if (timer) clearTimeout(timer);
		timer = setTimeout(() => void cycle(`changed: ${directory}/${file.replaceAll('\\', '/')}`), 250);
	});
}

await cycle('first build');
console.log('[dev] watching packages/core, packages/desktop and plugins. Changes to main.ts need a full restart of Fluxer.');
