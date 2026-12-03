import { describe, expect, it } from 'vitest';
import { compareVersions, parseGitHubReleases, pickUpdate, type ReleaseInfo } from '../src/updates/version.ts';

const release = (version: string, prerelease = false): ReleaseInfo => ({ version, prerelease, url: '', notes: '', publishedAt: '', assets: [] });

describe('compareVersions', () => {
	it('follows semantic versioning order', () => {
		const sorted = ['0.10.0', '0.2.0', '1.0.0', '1.0.0-beta.2', '1.0.0-beta.10', '1.0.0-alpha', '0.2.1'].sort(compareVersions);
		expect(sorted).toEqual(['0.2.0', '0.2.1', '0.10.0', '1.0.0-alpha', '1.0.0-beta.2', '1.0.0-beta.10', '1.0.0']);
	});

	it('ignores a leading v and rejects garbage', () => {
		expect(compareVersions('v1.2.3', '1.2.3')).toBe(0);
		expect(() => compareVersions('latest', '1.0.0')).toThrow();
	});
});

describe('pickUpdate', () => {
	const releases = [release('0.2.0'), release('0.3.0'), release('0.4.0-beta.1', true)];

	it('offers only stable releases on the stable channel', () => {
		expect(pickUpdate(releases, '0.2.0', 'stable')?.version).toBe('0.3.0');
	});

	it('offers the newest release, beta or not, on the beta channel', () => {
		expect(pickUpdate(releases, '0.2.0', 'beta')?.version).toBe('0.4.0-beta.1');
		expect(pickUpdate([...releases, release('0.4.0')], '0.4.0-beta.1', 'beta')?.version).toBe('0.4.0');
	});

	it('never offers a downgrade, even when leaving the beta channel', () => {
		expect(pickUpdate(releases, '0.4.0-beta.1', 'stable')).toBeNull();
		expect(pickUpdate(releases, '0.3.0', 'stable')).toBeNull();
	});
});

describe('parseGitHubReleases', () => {
	it('keeps published releases with a version tag and their assets', () => {
		const parsed = parseGitHubReleases([
			{ tag_name: 'v0.3.0', prerelease: false, draft: false, html_url: 'https://x/r', body: 'notes', published_at: 'today', assets: [{ name: 'a.js', browser_download_url: 'https://x/a.js' }, { name: 1 }] },
			{ tag_name: 'v0.4.0', draft: true },
			{ tag_name: 'nightly' },
			null,
		]);
		expect(parsed).toEqual([{ version: '0.3.0', prerelease: false, url: 'https://x/r', notes: 'notes', publishedAt: 'today', assets: [{ name: 'a.js', url: 'https://x/a.js' }] }]);
		expect(parseGitHubReleases({ message: 'rate limited' })).toEqual([]);
	});
});
