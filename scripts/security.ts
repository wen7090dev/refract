// Run before every push or release: `pnpm security`. Exits with 1 when something must be fixed.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const problems: string[] = [];

function git(...args: string[]): string {
	return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

const SECRET_PATTERNS: ReadonlyArray<[string, RegExp]> = [
	['private key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
	['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
	['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
	['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/],
	['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
	['npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
	['secret key (sk-)', /\bsk-(?:[a-z]+-)?[A-Za-z0-9_-]{32,}\b/],
	['Stripe key', /\b[rs]k_live_[A-Za-z0-9]{20,}\b/],
	['Discord-style bot token', /\b[MN][A-Za-z\d]{23,25}\.[\w-]{6}\.[\w-]{27,38}\b/],
	['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
	['password assignment', /\b(?:password|passwd|secret|api_?key|access_?token)\s*[:=]\s*['"][^'"\s]{8,}['"]/i],
];

// Files that must never be published: local settings, logs, keys, dependencies and build output.
const FORBIDDEN_FILES: ReadonlyArray<[string, RegExp]> = [
	['environment file', /(^|\/)\.env(\.(?!example$)[^/]*)?$/],
	['key or certificate', /\.(pem|key|p12|pfx|keystore|jks)$/i],
	['Refract settings or log', /(^|\/)(settings\.json|refract\.log|bundled-plugins\.json)$/],
	['dependency folder or build output', /(^|\/)(node_modules|dist)\//],
];

const tracked = git('ls-files', '-z').split('\0').filter(Boolean);

for (const file of tracked) {
	for (const [label, pattern] of FORBIDDEN_FILES) {
		if (pattern.test(file)) problems.push(`${file}: ${label} is tracked by git`);
	}
	const path = join(root, file);
	if (!existsSync(path) || statSync(path).size > 2 * 1024 * 1024 || file === 'pnpm-lock.yaml' || file === 'scripts/security.ts') continue;
	const text = readFileSync(path, 'utf8');
	if (text.includes('\0')) continue;
	text.split('\n').forEach((line, index) => {
		for (const [label, pattern] of SECRET_PATTERNS) {
			if (pattern.test(line)) problems.push(`${file}:${index + 1}: looks like a ${label}`);
		}
	});
}

// The runtime must stay CSP-friendly: no eval or Function constructor in what runs inside Fluxer.
const shipped = [join(root, 'dist', 'renderer.js'), join(root, 'dist', 'desktop'), join(root, 'dist', 'plugins')];
function scanBuilt(path: string): void {
	if (!existsSync(path)) return;
	if (statSync(path).isDirectory()) {
		for (const name of readdirSync(path)) scanBuilt(join(path, name));
		return;
	}
	if (!path.endsWith('.js')) return;
	const code = readFileSync(path, 'utf8');
	if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(code)) problems.push(`${path}: uses eval or new Function`);
}
shipped.forEach(scanBuilt);
if (!existsSync(join(root, 'dist', 'renderer.js'))) console.log('note: no build found, run "pnpm build" first to check the shipped files too');

// pnpm sets npm_execpath to its own entry point, which avoids going through a shell for pnpm.cmd on Windows.
const pnpm = process.env.npm_execpath;
try {
	const options = { cwd: root, stdio: 'pipe', encoding: 'utf8' } as const;
	if (pnpm?.endsWith('.js') || pnpm?.endsWith('.cjs')) execFileSync(process.execPath, [pnpm, 'audit', '--audit-level', 'moderate'], options);
	else execFileSync('pnpm', ['audit', '--audit-level', 'moderate'], options);
} catch (error) {
	const output = String((error as { stdout?: string }).stdout ?? error);
	problems.push(`pnpm audit reported vulnerable dependencies:\n${output.trim()}`);
}

if (problems.length > 0) {
	console.error(`Security check failed (${problems.length}):`);
	for (const problem of problems) console.error(`  - ${problem}`);
	process.exitCode = 1;
} else {
	console.log(`Security check passed: ${tracked.length} tracked files, build output and dependencies.`);
}
