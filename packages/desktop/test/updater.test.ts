import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ReleaseInfo } from '../../core/src/updates/version.ts';
import { installRelease, parseChecksums, type UpdateTarget } from '../src/updater.ts';

const repo = 'someone/refract';
const base = `https://github.com/${repo}/releases/download/v0.3.0/`;
let root: string;
let target: UpdateTarget;
let served: Map<string, Buffer>;

const sha = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

function release(names: string[], overrides: Partial<ReleaseInfo> = {}): ReleaseInfo {
	return { version: '0.3.0', prerelease: false, url: '', notes: '', publishedAt: '', assets: names.map((name) => ({ name, url: base + name })), ...overrides };
}

function serve(files: Record<string, string>, tamper: string | null = null): string[] {
	served = new Map(Object.entries(files).map(([name, text]) => [base + name, Buffer.from(text)]));
	const sums = Object.entries(files)
		.map(([name, text]) => `${sha(Buffer.from(name === tamper ? `${text}!` : text))}  ${name}`)
		.join('\n');
	served.set(`${base}SHA256SUMS`, Buffer.from(sums));
	return [...Object.keys(files), 'SHA256SUMS'];
}

const fetchFile = async (url: string): Promise<Buffer> => {
	const bytes = served.get(url);
	if (!bytes) throw new Error(`404 ${url}`);
	return bytes;
};

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'refract-update-'));
	target = { repo, currentVersion: '0.2.0', desktopDir: join(root, 'desktop'), pluginsDir: join(root, 'plugins') };
	mkdirSync(target.desktopDir);
	mkdirSync(target.pluginsDir);
	for (const file of ['main.js', 'preload.js', 'renderer.js']) writeFileSync(join(target.desktopDir, file), 'old');
	writeFileSync(join(target.pluginsDir, 'member-count.js'), '/*! Refract plugin "member-count" | AGPL */\nold');
	writeFileSync(join(target.pluginsDir, 'mine.js'), '// my own plugin');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const payload = {
	'refract-main.js': 'new main',
	'refract-preload.js': 'new preload',
	'refract-renderer.js': 'new renderer',
	'member-count.js': '/*! Refract plugin "member-count" | AGPL */\nnew',
	'silent-typing.js': '/*! Refract plugin "silent-typing" | AGPL */\nnew',
	'mine.js': 'not mine',
};

describe('installRelease', () => {
	it('replaces the payload and the official plugins already installed, nothing else', async () => {
		const names = serve(payload);
		const installed = await installRelease(release(names), target, fetchFile);

		expect(installed.sort()).toEqual(['member-count.js', 'refract-main.js', 'refract-preload.js', 'refract-renderer.js']);
		expect(readFileSync(join(target.desktopDir, 'renderer.js'), 'utf8')).toBe('new renderer');
		expect(readFileSync(join(target.pluginsDir, 'member-count.js'), 'utf8')).toContain('new');
		expect(readFileSync(join(target.pluginsDir, 'mine.js'), 'utf8')).toBe('// my own plugin');
		expect(() => readFileSync(join(target.pluginsDir, 'silent-typing.js'))).toThrow();
	});

	it('writes nothing when one checksum does not match', async () => {
		const names = serve(payload, 'member-count.js');
		await expect(installRelease(release(names), target, fetchFile)).rejects.toThrow(/Checksum mismatch for member-count.js/);
		expect(readFileSync(join(target.desktopDir, 'renderer.js'), 'utf8')).toBe('old');
	});

	it('refuses downgrades and files hosted anywhere else', async () => {
		const names = serve(payload);
		await expect(installRelease(release(names, { version: '0.2.0' }), target, fetchFile)).rejects.toThrow(/not newer/);
		const elsewhere = release(names);
		elsewhere.assets[0] = { name: elsewhere.assets[0]!.name, url: 'https://evil.example/refract-main.js' };
		await expect(installRelease(elsewhere, target, fetchFile)).rejects.toThrow(/Refusing to download/);
	});
});

describe('parseChecksums', () => {
	it('reads sha256sum output', () => {
		const hash = 'a'.repeat(64);
		expect(parseChecksums(`${hash}  file.js\n${hash} *other.js\nnoise`)).toEqual(new Map([['file.js', hash], ['other.js', hash]]));
	});
});
