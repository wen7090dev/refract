import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { type Command, isCommand, runCommand } from './commands.ts';
import { type Channel, findResourcesDir } from './paths.ts';

const PAYLOAD_FILES = ['main.js', 'preload.js', 'renderer.js'] as const;

interface SeaModule {
	isSea(): boolean;
	getAsset(key: string, encoding: 'utf8'): string;
}

// Inside the single-file installer the payload ships as embedded assets.
function payloadDir(): string {
	let sea: SeaModule | null = null;
	try {
		sea = require('node:sea') as SeaModule;
	} catch {
		sea = null;
	}
	if (!sea?.isSea()) return resolve(__dirname, '..', 'desktop');

	const dir = mkdtempSync(join(tmpdir(), 'refract-payload-'));
	for (const file of PAYLOAD_FILES) writeFileSync(join(dir, file), sea.getAsset(file, 'utf8'));
	return dir;
}

function fluxerExecutable(resourcesDir: string): string {
	return join(dirname(resourcesDir), process.platform === 'win32' ? 'Fluxer.exe' : 'fluxer');
}

function isFluxerRunning(): boolean {
	if (process.platform !== 'win32') return false;
	try {
		return execFileSync('tasklist', ['/FI', 'IMAGENAME eq Fluxer.exe', '/NH'], { encoding: 'utf8' }).includes('Fluxer.exe');
	} catch {
		return false;
	}
}

function stopFluxer(): void {
	execFileSync('taskkill', ['/IM', 'Fluxer.exe', '/F'], { stdio: 'ignore' });
	const until = Date.now() + 10_000;
	const pause = new Int32Array(new SharedArrayBuffer(4));
	while (isFluxerRunning() && Date.now() < until) Atomics.wait(pause, 0, 0, 500);
}

async function interactive(): Promise<void> {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const ask = async (question: string): Promise<string> => (await rl.question(question)).trim().toLowerCase();

	try {
		console.log('Refract — client mod for Fluxer');
		console.log('Not affiliated with Fluxer Platform AB. Plugins run inside Fluxer and can act as you.\n');

		const channels = (['stable', 'canary'] as const).filter((channel) => findResourcesDir(channel) !== null);
		if (channels.length === 0) {
			console.log('No Fluxer desktop install found. Install Fluxer from https://fluxer.com/download first.');
			return;
		}
		let channel: Channel = channels[0]!;
		if (channels.length > 1) {
			channel = (await ask('Both Fluxer and Fluxer Canary are installed. Patch Canary? [y/N] ')) === 'y' ? 'canary' : 'stable';
		}

		const payload = payloadDir();
		for (const line of runCommand('status', { channel, payloadDir: payload })) console.log(line);

		const choice = await ask('\n[1] Install or repair   [2] Uninstall   [3] Quit\n> ');
		const command: Command | null = choice === '1' ? 'install' : choice === '2' ? 'uninstall' : null;
		if (!command) return;

		if (isFluxerRunning()) {
			if ((await ask('Fluxer is running and has to be closed first. Close it now? [Y/n] ')) === 'n') return;
			stopFluxer();
		}

		for (const line of runCommand(command, { channel, payloadDir: payload })) console.log(line);

		const resources = findResourcesDir(channel);
		if (resources && existsSync(fluxerExecutable(resources)) && (await ask('\nStart Fluxer now? [Y/n] ')) !== 'n') {
			spawn(fluxerExecutable(resources), [], { detached: true, stdio: 'ignore' }).unref();
		}
	} catch (error) {
		console.error(`\nError: ${error instanceof Error ? error.message : String(error)}`);
	} finally {
		await rl.question('\nPress Enter to close.');
		rl.close();
	}
}

async function main(): Promise<void> {
	const [command, ...rest] = process.argv.slice(2);
	if (!command) return interactive();

	if (!isCommand(command)) {
		console.error(`Unknown command "${command}". Use install, repair, uninstall or status.`);
		process.exitCode = 1;
		return;
	}
	try {
		const channel: Channel = rest.includes('--canary') ? 'canary' : 'stable';
		for (const line of runCommand(command, { channel, payloadDir: payloadDir() })) console.log(line);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	}
}

void main();
