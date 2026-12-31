import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';

const quote = (value: string): string => `'${value.replaceAll("'", "''")}'`;

// The script has to outlive Fluxer without showing a window. powershell.exe exits right away, with code 0,
// when it is spawned detached (no console), and Node kills non-detached children along with Fluxer.
// Going through "start /b" gives it cmd's hidden console and lets it survive.
export function launchAutoRepair(script: string, resourcesDir: string, stubPath: string, pollSeconds = 5): void {
	const command = `& ${quote(script)} -ResourcesDir ${quote(resourcesDir)} -StubPath ${quote(stubPath)} -PollSeconds ${pollSeconds}`;
	// Encoded so that no character of a user's folder name means anything to cmd.
	const encoded = Buffer.from(command, 'utf16le').toString('base64');
	const { PSModulePath: _ignored, ...env } = process.env;
	const result = spawnSync(
		'cmd.exe',
		['/d', '/c', 'start', '""', '/b', 'powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
		// Not Fluxer's folder: a process sitting in it would stop the update from replacing it.
		{ cwd: dirname(script), env, stdio: 'ignore', windowsHide: true, timeout: 5000 },
	);
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`cmd.exe exited with ${result.status}`);
}
