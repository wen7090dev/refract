// Shared by the main process and the sandboxed preload, so nothing here can import a Node module.
export const CALL_CHANNEL = 'refract:call';
export const INVOKE_CHANNEL = 'refract:invoke';
export const LOG_CHANNEL = 'refract:log';
/** Set by the main process. After an in-app update, a new preload can meet an older main process that never answers. */
export const READY_VARIABLE = 'REFRACT_IPC';

export type CallResult = { value: unknown } | { error: string };

export interface PageScript {
	name: string;
	code: string;
}

export const PLUGIN_DATA_METHODS = ['read', 'write', 'readFile', 'writeFile', 'remove', 'list', 'size', 'clear', 'open'] as const;

const SKIPPED_PROTOCOLS = new Set(['file:', 'about:', 'data:', 'devtools:', 'chrome:', 'chrome-extension:']);

export function isFluxerUrl(address: string): boolean {
	if (!URL.canParse(address)) return false;
	const { protocol, hostname } = new URL(address);
	if (SKIPPED_PROTOCOLS.has(protocol)) return false;
	if (protocol === 'https:' || protocol === 'http:') return hostname === 'fluxer.app' || hostname.endsWith('.fluxer.app');
	return true;
}
