export type UpdateChannel = 'stable' | 'beta';

export interface ReleaseAsset {
	name: string;
	url: string;
}

export interface ReleaseInfo {
	version: string;
	prerelease: boolean;
	url: string;
	notes: string;
	publishedAt: string;
	assets: ReleaseAsset[];
}

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function isVersion(value: string): boolean {
	return VERSION.test(value);
}

// Semantic versioning order: 1.2.0-beta.2 < 1.2.0-beta.10 < 1.2.0 < 1.2.1.
export function compareVersions(a: string, b: string): number {
	const left = VERSION.exec(a);
	const right = VERSION.exec(b);
	if (!left || !right) throw new Error(`Not a version: ${left ? b : a}`);
	for (let index = 1; index <= 3; index++) {
		const difference = Number(left[index]) - Number(right[index]);
		if (difference !== 0) return Math.sign(difference);
	}
	const leftPre = left[4];
	const rightPre = right[4];
	if (leftPre === rightPre) return 0;
	if (leftPre === undefined) return 1;
	if (rightPre === undefined) return -1;

	const leftParts = leftPre.split('.');
	const rightParts = rightPre.split('.');
	for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index++) {
		const l = leftParts[index];
		const r = rightParts[index];
		if (l === undefined) return -1;
		if (r === undefined) return 1;
		const ln = /^\d+$/.test(l) ? Number(l) : null;
		const rn = /^\d+$/.test(r) ? Number(r) : null;
		if (ln !== null && rn !== null && ln !== rn) return Math.sign(ln - rn);
		if (ln !== null && rn === null) return -1;
		if (ln === null && rn !== null) return 1;
		if (l !== r) return l < r ? -1 : 1;
	}
	return 0;
}

/** The newest release above `current` that the channel accepts, if any. Beta also gets stable releases. */
export function pickUpdate(releases: readonly ReleaseInfo[], current: string, channel: UpdateChannel): ReleaseInfo | null {
	let best: ReleaseInfo | null = null;
	for (const release of releases) {
		if (!isVersion(release.version)) continue;
		if (release.prerelease && channel !== 'beta') continue;
		if (compareVersions(release.version, current) <= 0) continue;
		if (!best || compareVersions(release.version, best.version) > 0) best = release;
	}
	return best;
}

interface GitHubRelease {
	tag_name?: unknown;
	prerelease?: unknown;
	draft?: unknown;
	html_url?: unknown;
	body?: unknown;
	published_at?: unknown;
	assets?: unknown;
}

// Shared by the desktop app and the browser extension, which both read GitHub's release list.
export function parseGitHubReleases(json: unknown): ReleaseInfo[] {
	if (!Array.isArray(json)) return [];
	const releases: ReleaseInfo[] = [];
	for (const item of json as GitHubRelease[]) {
		if (item === null || typeof item !== 'object' || item.draft === true || typeof item.tag_name !== 'string') continue;
		const version = item.tag_name.replace(/^v/, '');
		if (!isVersion(version)) continue;
		const assets = Array.isArray(item.assets)
			? (item.assets as Array<{ name?: unknown; browser_download_url?: unknown }>)
					.filter((asset) => typeof asset?.name === 'string' && typeof asset.browser_download_url === 'string')
					.map((asset) => ({ name: asset.name as string, url: asset.browser_download_url as string }))
			: [];
		releases.push({
			version,
			prerelease: item.prerelease === true,
			url: typeof item.html_url === 'string' ? item.html_url : '',
			notes: typeof item.body === 'string' ? item.body.slice(0, 4000) : '',
			publishedAt: typeof item.published_at === 'string' ? item.published_at : '',
			assets,
		});
	}
	return releases;
}
