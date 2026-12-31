// Only the slice of Electron that Refract touches. Pulling in the real `electron`
// package would download a whole Electron binary just for types.
declare module 'electron' {
	interface PreloadScriptRegistration {
		type: 'frame' | 'service-worker';
		id?: string;
		filePath: string;
	}

	interface Session {
		registerPreloadScript(script: PreloadScriptRegistration): string;
	}

	interface App {
		on(event: 'session-created', listener: (session: Session) => void): this;
		on(event: 'will-quit', listener: () => void): this;
		setAppPath(path: string): void;
		getAppPath(): string;
	}

	interface WebFrame {
		executeJavaScript(code: string, userGesture?: boolean): Promise<unknown>;
	}

	interface Shell {
		openPath(path: string): Promise<string>;
		showItemInFolder(path: string): void;
	}

	export const shell: Shell;

	interface ContextBridge {
		exposeInMainWorld(key: string, api: Record<string, unknown>): void;
	}

	export interface IpcEvent {
		readonly senderFrame: { readonly url: string; readonly parent: object | null } | null;
		returnValue?: unknown;
	}

	interface IpcMain {
		on(channel: string, listener: (event: IpcEvent, ...args: unknown[]) => void): this;
		handle(channel: string, listener: (event: IpcEvent, ...args: unknown[]) => unknown): void;
	}

	interface IpcRenderer {
		invoke(channel: string, ...args: unknown[]): Promise<unknown>;
		send(channel: string, ...args: unknown[]): void;
		sendSync(channel: string, ...args: unknown[]): unknown;
	}

	export const app: App;
	export const webFrame: WebFrame;
	export const contextBridge: ContextBridge;
	export const ipcMain: IpcMain;
	export const ipcRenderer: IpcRenderer;
}

declare namespace NodeJS {
	interface Process {
		readonly isMainFrame: boolean;
		readonly resourcesPath: string;
	}
}
