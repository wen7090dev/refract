// Runs in the extension's isolated world. Fluxer's content security policy stops the page from
// reaching GitHub, so Refract asks this script for the release list through window messages.
import { parseGitHubReleases } from '../../core/src/updates/version.ts';

declare const __REFRACT_REPO__: string;

document.documentElement.dataset.refractBridge = '1';

let lastRequest = 0;

window.addEventListener('message', (event) => {
	const data: unknown = event.data;
	if (event.source !== window || event.origin !== location.origin) return;
	if (data === null || typeof data !== 'object' || (data as { refract?: unknown }).refract !== 'releases-request') return;
	const id = (data as { id?: unknown }).id;
	if (typeof id !== 'string' || id.length > 32) return;

	const reply = (payload: Record<string, unknown>): void => window.postMessage({ refract: 'releases-response', id, ...payload }, location.origin);
	// GitHub allows 60 anonymous requests an hour; the page has no reason to ask more than once a minute.
	if (Date.now() - lastRequest < 60_000) {
		reply({ error: 'Checked less than a minute ago, try again later.' });
		return;
	}
	lastRequest = Date.now();

	fetch(`https://api.github.com/repos/${__REFRACT_REPO__}/releases?per_page=30`, { headers: { accept: 'application/vnd.github+json' } })
		.then(async (response) => {
			if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
			reply({ releases: parseGitHubReleases(await response.json()) });
		})
		.catch((error: unknown) => reply({ error: error instanceof Error ? error.message : String(error) }));
});
