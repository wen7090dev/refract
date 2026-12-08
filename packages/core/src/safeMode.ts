import { readJson, writeJson } from './storage.ts';

const KEY = 'boot';
export const FAILED_STARTS_LIMIT = 3;
/** How long Fluxer must keep running, plugins started, before a start counts as good. */
export const HEALTHY_AFTER_MS = 20_000;

interface BootRecord {
	failed: number;
}

function isBootRecord(value: unknown): value is BootRecord {
	return typeof value === 'object' && value !== null && Number.isInteger((value as BootRecord).failed);
}

/**
 * Every start counts as failed until markHealthy is called. After too many in a row, the next start is
 * in safe mode and the count starts over, so a reload tries the plugins again.
 */
export function nextBoot(failed: number): { safeMode: boolean; failed: number } {
	const safeMode = failed >= FAILED_STARTS_LIMIT;
	return { safeMode, failed: safeMode ? 0 : failed + 1 };
}

export function enterBoot(): boolean {
	const { safeMode, failed } = nextBoot(readJson(KEY, isBootRecord, { failed: 0 }).failed);
	writeJson(KEY, { failed });
	return safeMode;
}

export function markHealthy(): void {
	writeJson(KEY, { failed: 0 });
}
