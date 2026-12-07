import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { app, ipcMain } from 'electron';
import { log } from './log.ts';
import { DOWNLOAD_CHANNEL, download, releaseDownloadPrefix } from './updater.ts';

declare const __REFRACT_REPO__: string;

const preloadPath = join(__dirname, 'preload.js');
log('main', `loaded in Electron ${process.versions.electron}`);

// Release files redirect to a host that sends no CORS headers, so a fetch from the page or the preload
// fails with "Failed to fetch". Node's fetch in the main process has no such rule.
ipcMain.handle(DOWNLOAD_CHANNEL, async (_event, url: unknown) => {
	if (typeof url !== 'string' || !url.startsWith(releaseDownloadPrefix(__REFRACT_REPO__))) throw new Error(`Refusing to download ${String(url)}`);
	return download(url);
});

app.on('session-created', (session) => {
	try {
		const id = session.registerPreloadScript({ type: 'frame', id: 'refract', filePath: preloadPath });
		log('main', `preload registered on a session (${id})`);
	} catch (error) {
		log('main', 'could not register the preload script', error);
	}
});

// Fluxer applies its updates while it is closed and the new files do not include Refract.
// The script waits for that to finish and puts the stub back (Windows only for now).
function armAutoRepair(): void {
	const script = join(__dirname, 'auto-repair.ps1');
	const stub = join(__dirname, 'stub.asar');
	if (process.platform !== 'win32' || !existsSync(script) || !existsSync(stub)) return;
	try {
		const args = ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', script];
		const { PSModulePath: _ignored, ...env } = process.env;
		const child = spawn('powershell.exe', [...args, '-ResourcesDir', process.resourcesPath, '-StubPath', stub], {
			env,
			detached: true,
			stdio: 'ignore',
			windowsHide: true,
		});
		child.unref();
	} catch (error) {
		log('main', 'could not start auto-repair', error);
	}
}

app.on('will-quit', armAutoRepair);
