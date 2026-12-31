import { contextBridge, ipcRenderer, webFrame } from 'electron';
import { CALL_CHANNEL, type CallResult, INVOKE_CHANNEL, isFluxerUrl, LOG_CHANNEL, type PageScript, PLUGIN_DATA_METHODS, READY_VARIABLE } from './ipc.ts';

function log(...parts: unknown[]): void {
	ipcRenderer.send(LOG_CHANNEL, parts.map((part) => (part instanceof Error ? (part.stack ?? part.message) : String(part))).join(' '));
}

function call(name: string, ...args: unknown[]): unknown {
	const result = ipcRenderer.sendSync(CALL_CHANNEL, name, ...args) as CallResult;
	if ('error' in result) throw new Error(result.error);
	return result.value;
}

const method =
	(name: string) =>
	(...args: unknown[]): unknown =>
		call(name, ...args);

// executeJavaScript only says "Script failed to execute", so the page reports its own error back.
function run({ code, name }: PageScript): void {
	const wrapped = `(() => { try { ${code}\n; return null; } catch (error) { return String(error && error.stack || error); } })()`;
	webFrame
		.executeJavaScript(wrapped)
		.then((error: unknown) => {
			if (error) log(`${name} threw in the page:`, error);
		})
		.catch((error: unknown) => log(`${name} could not run`, error));
}

// Fluxer reconciles localStorage with its own store on startup and drops keys it does not know,
// so on desktop Refract keeps its settings in a file next to the payload.
function exposeNative(): void {
	contextBridge.exposeInMainWorld('RefractNative', {
		updates: {
			releases: () => ipcRenderer.invoke(INVOKE_CHANNEL, 'releases'),
			install: (version: unknown) => ipcRenderer.invoke(INVOKE_CHANNEL, 'install', version),
		},
		openPluginsFolder: method('openPluginsFolder'),
		data: Object.fromEntries(PLUGIN_DATA_METHODS.map((name) => [name, method(`data.${name}`)])),
		saveBackup: method('saveBackup'),
		readSettings: method('readSettings'),
		writeSettings: (json: unknown) => {
			try {
				return call('writeSettings', json);
			} catch (error) {
				log('could not save settings', error);
				return false;
			}
		},
	});
}

if (window === window.top && isFluxerUrl(location.href)) {
	if (process.env[READY_VARIABLE] !== '1') {
		console.warn('[Refract] Quit Fluxer completely and start it again to finish the update.');
	} else {
		log(`injecting into ${location.href}`);
		try {
			exposeNative();
			for (const script of call('scripts') as PageScript[]) run(script);
		} catch (error) {
			log('failed to inject', error);
		}
	}
}
