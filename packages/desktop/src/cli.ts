import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { install, installedFluxerVersion, status, uninstall } from './installer.ts';
import { type Channel, dataDir, findResourcesDir } from './paths.ts';

const USAGE = `Usage: pnpm desktop <command> [options]

Commands:
  install     Inject Refract into the Fluxer desktop app
  repair      Same as install, run it after a Fluxer update
  uninstall   Remove Refract from the Fluxer desktop app
  status      Show whether Refract is installed

Options:
  --canary              Target Fluxer Canary
  --resources <dir>     Fluxer "resources" folder, if it is not auto-detected
`;

function main(): number {
	const { positionals, values } = parseArgs({
		allowPositionals: true,
		options: {
			canary: { type: 'boolean', default: false },
			resources: { type: 'string' },
			help: { type: 'boolean', short: 'h', default: false },
		},
	});

	const command = positionals[0];
	if (values.help || !command) {
		console.log(USAGE);
		return command ? 0 : 1;
	}

	const channel: Channel = values.canary ? 'canary' : 'stable';
	const resourcesDir = values.resources ? resolve(values.resources) : findResourcesDir(channel);
	if (!resourcesDir) {
		console.error(`Could not find a Fluxer ${channel} install. Pass --resources <path to the resources folder>.`);
		return 1;
	}
	const options = { resourcesDir, dataDir: dataDir(), payloadDir: resolve(import.meta.dirname, '../../../dist/desktop') };

	switch (command) {
		case 'install':
		case 'repair':
			install(options);
			console.log(`Refract installed into ${resourcesDir}`);
			console.log(`Extra plugins (.js) go in ${join(options.dataDir, 'plugins')}.`);
			console.log('Fully quit Fluxer (tray icon > Quit) and start it again.');
			return 0;
		case 'uninstall':
			console.log(uninstall(options) ? 'Refract removed. Restart Fluxer.' : 'Refract was not installed.');
			return 0;
		case 'status': {
			const state = status(options);
			const version = installedFluxerVersion(resourcesDir);
			console.log(`Fluxer resources: ${resourcesDir}`);
			console.log(`Refract: ${state}${version ? ` (installed on Fluxer ${version})` : ''}`);
			return 0;
		}
		default:
			console.error(`Unknown command "${command}".\n\n${USAGE}`);
			return 1;
	}
}

try {
	process.exitCode = main();
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
