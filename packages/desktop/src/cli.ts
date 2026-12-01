import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { isCommand, runCommand } from './commands.ts';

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
	if (!isCommand(command)) {
		console.error(`Unknown command "${command}".\n\n${USAGE}`);
		return 1;
	}

	const lines = runCommand(command, {
		channel: values.canary ? 'canary' : 'stable',
		resourcesDir: values.resources ? resolve(values.resources) : undefined,
		payloadDir: resolve(import.meta.dirname, '../../../dist/desktop'),
	});
	for (const line of lines) console.log(line);
	return 0;
}

try {
	process.exitCode = main();
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
