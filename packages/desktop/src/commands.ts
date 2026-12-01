import { join } from 'node:path';
import { fluxerVersion, install, status, uninstall } from './installer.ts';
import { type Channel, dataDir, findResourcesDir } from './paths.ts';

export type Command = 'install' | 'repair' | 'uninstall' | 'status';

export const COMMANDS: readonly Command[] = ['install', 'repair', 'uninstall', 'status'];

export function isCommand(value: unknown): value is Command {
	return typeof value === 'string' && (COMMANDS as readonly string[]).includes(value);
}

export interface CommandOptions {
	channel: Channel;
	resourcesDir?: string | undefined;
	payloadDir: string;
}

export function runCommand(command: Command, { channel, resourcesDir, payloadDir }: CommandOptions): string[] {
	const resources = resourcesDir ?? findResourcesDir(channel);
	if (!resources) {
		throw new Error(`Could not find a Fluxer ${channel} install. Pass --resources <path to the resources folder>.`);
	}
	const options = { resourcesDir: resources, dataDir: dataDir(), payloadDir };

	switch (command) {
		case 'install':
		case 'repair':
			install(options);
			return [
				`Refract installed into ${resources}`,
				`Extra plugins (.js) go in ${join(options.dataDir, 'plugins')}.`,
				'Start Fluxer again to load it. After a Fluxer update, Refract puts itself back once Fluxer is closed.',
			];
		case 'uninstall':
			return [uninstall(options) ? 'Refract removed. Start Fluxer again.' : 'Refract was not installed.'];
		case 'status': {
			const version = fluxerVersion(resources);
			return [`Fluxer ${version ?? '(unknown version)'} in ${resources}`, `Refract: ${status(options)}`];
		}
	}
}
