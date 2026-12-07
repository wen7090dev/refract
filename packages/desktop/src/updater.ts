import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareVersions, isVersion, parseGitHubReleases, type ReleaseInfo } from '../../core/src/updates/version.ts';

// Release assets that replace the desktop payload, and the file name each one is installed as.
export const CORE_ASSETS: Readonly<Record<string, string>> = {
	'refract-main.js': 'main.js',
	'refract-preload.js': 'preload.js',
	'refract-renderer.js': 'renderer.js',
};
export const CHECKSUMS_ASSET = 'SHA256SUMS';
export const DOWNLOAD_CHANNEL = 'refract:download-release-file';

export const releaseDownloadPrefix = (repo: string): string => `https://github.com/${repo}/releases/download/`;
const PLUGIN_BANNER = /^\/\*! Refract plugin "[a-z][a-z0-9-]{1,40}"/;

export type Download = (url: string) => Promise<Buffer>;

export interface UpdateTarget {
	repo: string;
	currentVersion: string;
	desktopDir: string;
	pluginsDir: string;
}

export async function fetchReleases(repo: string): Promise<ReleaseInfo[]> {
	const response = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
		headers: { accept: 'application/vnd.github+json', 'user-agent': 'Refract-updater' },
	});
	if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
	return parseGitHubReleases(await response.json());
}

export const download: Download = async (url) => {
	const response = await fetch(url, { headers: { 'user-agent': 'Refract-updater' } });
	if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
	return Buffer.from(await response.arrayBuffer());
};

export function parseChecksums(text: string): Map<string, string> {
	const sums = new Map<string, string>();
	for (const line of text.split(/\r?\n/)) {
		const match = /^([a-f0-9]{64}) [ *]?(\S+)$/.exec(line.trim());
		if (match) sums.set(match[2]!, match[1]!);
	}
	return sums;
}

// Plugins Refract shipped carry its banner on their first line. Anything else in the folder is the user's.
function officialPlugins(pluginsDir: string): string[] {
	if (!existsSync(pluginsDir)) return [];
	return readdirSync(pluginsDir).filter((name) => {
		if (!name.endsWith('.js')) return false;
		try {
			return PLUGIN_BANNER.test(readFileSync(join(pluginsDir, name), 'utf8').slice(0, 200));
		} catch {
			return false;
		}
	});
}

/**
 * Downloads a release's payload and the official plugins already installed, checks every file against
 * the release's SHA256SUMS, then swaps them in. Nothing is written unless every file checks out.
 */
export async function installRelease(release: ReleaseInfo, target: UpdateTarget, fetchFile: Download = download): Promise<string[]> {
	if (!isVersion(release.version) || compareVersions(release.version, target.currentVersion) <= 0) {
		throw new Error(`${release.version} is not newer than ${target.currentVersion}`);
	}
	const allowedPrefix = releaseDownloadPrefix(target.repo);
	const assetUrl = (name: string): string => {
		const asset = release.assets.find((candidate) => candidate.name === name);
		if (!asset) throw new Error(`The release has no ${name}`);
		if (!asset.url.startsWith(allowedPrefix)) throw new Error(`Refusing to download ${name} from ${asset.url}`);
		return asset.url;
	};

	const sums = parseChecksums((await fetchFile(assetUrl(CHECKSUMS_ASSET))).toString('utf8'));
	const wanted: Array<{ asset: string; destination: string }> = [
		...Object.entries(CORE_ASSETS).map(([asset, file]) => ({ asset, destination: join(target.desktopDir, file) })),
		...officialPlugins(target.pluginsDir)
			.filter((name) => release.assets.some((asset) => asset.name === name))
			.map((name) => ({ asset: name, destination: join(target.pluginsDir, name) })),
	];

	const files = await Promise.all(
		wanted.map(async ({ asset, destination }) => {
			const bytes = await fetchFile(assetUrl(asset));
			const expected = sums.get(asset);
			const actual = createHash('sha256').update(bytes).digest('hex');
			if (!expected || expected !== actual) throw new Error(`Checksum mismatch for ${asset}`);
			return { destination, bytes };
		}),
	);

	const temps = files.map(({ destination, bytes }) => {
		const temp = `${destination}.update`;
		writeFileSync(temp, bytes);
		return { temp, destination };
	});
	try {
		for (const { temp, destination } of temps) renameSync(temp, destination);
	} finally {
		for (const { temp } of temps) rmSync(temp, { force: true });
	}
	return wanted.map(({ asset }) => asset);
}
