import { noteOpsWrite } from '$lib/client/noteOpsWrite';
import { echoKickagentCommand } from '$lib/devConsole/state.svelte';
import type { CommandOutcome } from './contracts';

/** A browser file for one `--flag`. The server stages it and appends the real path. */
export type ManifestRunFile = {
	flag: string;
	file: File;
};

/** Run a kickagent catalog command via the admin API (server-side execution). */
export async function runManifestCommand(
	command: string,
	args: string[] = [],
	files: readonly ManifestRunFile[] = []
): Promise<CommandOutcome> {
	echoKickagentCommand(
		command,
		files.length === 0 ? args : [...args, ...files.flatMap((item) => [item.flag, item.file.name])]
	);
	const res = await fetch('/api/kickagent/run', files.length === 0 ? jsonRun(command, args) : fileRun(command, args, files));

	const payload = (await res.json().catch(() => ({}))) as {
		outcome?: CommandOutcome;
		message?: string;
	};

	if (!res.ok) {
		throw new Error(payload.message ?? `kickagent run failed (${res.status})`);
	}

	const outcome = payload.outcome ?? {};
	noteOpsWrite(command, args, outcome);
	return outcome;
}

function jsonRun(command: string, args: string[]): RequestInit {
	return {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ command, args })
	};
}

/** Same `/api/kickagent/run` command. The body carries the file bytes; the server chooses the path. */
function fileRun(command: string, args: string[], files: readonly ManifestRunFile[]): RequestInit {
	const body = new FormData();
	body.set('command', command);
	body.set('args', JSON.stringify(args));
	body.set('fileFlags', JSON.stringify(files.map((item) => item.flag)));
	files.forEach((item, index) => {
		body.set(`file${index}`, item.file, item.file.name);
	});
	return { method: 'POST', body };
}
