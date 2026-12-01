import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

const logFile = join(__dirname, '..', 'refract.log');

export function log(scope: string, ...parts: unknown[]): void {
	const text = parts.map((part) => (part instanceof Error ? (part.stack ?? part.message) : String(part))).join(' ');
	try {
		appendFileSync(logFile, `[${new Date().toISOString()}] [${scope}] ${text}\n`);
	} catch {
		console.log(`[Refract:${scope}]`, text);
	}
}
