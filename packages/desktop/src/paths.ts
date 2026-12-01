import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type Channel = 'stable' | 'canary';

export function candidateResourceDirs(channel: Channel, platform = process.platform, env = process.env): string[] {
	const home = homedir();
	if (platform === 'win32') {
		const local = env.LOCALAPPDATA ?? join(home, 'AppData', 'Local');
		const folder = channel === 'canary' ? 'fluxer_desktop_canary' : 'fluxer_desktop';
		return [join(local, folder, 'current', 'resources')];
	}
	if (platform === 'darwin') {
		const appName = channel === 'canary' ? 'Fluxer Canary.app' : 'Fluxer.app';
		return [join('/Applications', appName, 'Contents', 'Resources'), join(home, 'Applications', appName, 'Contents', 'Resources')];
	}
	const optDir = channel === 'canary' ? 'fluxer-canary' : 'Fluxer';
	return [join('/opt', optDir, 'resources'), join('/usr/lib', channel === 'canary' ? 'fluxer-canary' : 'fluxer', 'resources')];
}

export function findResourcesDir(channel: Channel): string | null {
	return candidateResourceDirs(channel).find((dir) => existsSync(join(dir, 'app.asar'))) ?? null;
}

export function bundledRendererDir(resourcesDir: string): string {
	const moved = join(resourcesDir, '_app.asar.unpacked', 'dist', 'renderer');
	return existsSync(moved) ? moved : join(resourcesDir, 'app.asar.unpacked', 'dist', 'renderer');
}

export function dataDir(platform = process.platform, env = process.env): string {
	const home = homedir();
	if (platform === 'win32') return join(env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'Refract');
	if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'Refract');
	return join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'refract');
}
