import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { app, ipcMain, type IpcEvent, shell } from 'electron';
import { launchAutoRepair } from './autoRepair.ts';
import { CALL_CHANNEL, INVOKE_CHANNEL, isFluxerUrl, LOG_CHANNEL, READY_VARIABLE } from './ipc.ts';
import { log } from './log.ts';
import { createNative } from './native.ts';

declare const __REFRACT_VERSION__: string;
declare const __REFRACT_REPO__: string;

const preloadPath = join(__dirname, 'preload.js');
log('main', `loaded in Electron ${process.versions.electron}`);

// Fluxer sandboxes its page, so the preload cannot touch files or the network: it asks here instead.
const native = createNative({
	dataDir: join(__dirname, '..'),
	repo: __REFRACT_REPO__,
	version: __REFRACT_VERSION__,
	openFolder: (path) => void shell.openPath(path),
	showFile: (path) => shell.showItemInFolder(path),
	log: (...parts) => log('main', ...parts),
});
const isTrusted = ({ senderFrame }: IpcEvent): boolean => !!senderFrame && senderFrame.parent === null && isFluxerUrl(senderFrame.url);

ipcMain.on(CALL_CHANNEL, (event, name, ...args) => {
	event.returnValue = isTrusted(event) ? native.call(name, args) : { error: 'Refused' };
});
ipcMain.handle(INVOKE_CHANNEL, (event, name, ...args) => {
	if (!isTrusted(event)) throw new Error('Refused');
	return native.invoke(name, args);
});
ipcMain.on(LOG_CHANNEL, (event, text) => {
	if (isTrusted(event)) log('preload', String(text).slice(0, 4000));
});
process.env[READY_VARIABLE] = '1';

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
		launchAutoRepair(script, process.resourcesPath, stub);
	} catch (error) {
		log('main', 'could not start auto-repair', error);
	}
}

app.on('will-quit', armAutoRepair);
