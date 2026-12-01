import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const MAX_BYTES = 1024 * 1024;

export function readSettingsFile(path: string): string | null {
	try {
		return existsSync(path) ? readFileSync(path, 'utf8') : null;
	} catch {
		return null;
	}
}

export function writeSettingsFile(path: string, json: unknown): boolean {
	if (typeof json !== 'string' || json.length > MAX_BYTES) return false;
	try {
		const parsed: unknown = JSON.parse(json);
		if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
	} catch {
		return false;
	}
	const temp = `${path}.tmp`;
	writeFileSync(temp, json);
	renameSync(temp, path);
	return true;
}
