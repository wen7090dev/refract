import { closeSync, openSync, readSync } from 'node:fs';

interface AsarFile {
	offset?: string;
	size?: number;
	unpacked?: boolean;
	files?: Record<string, AsarFile>;
}

function read(fd: number, length: number, position: number): Buffer {
	const buffer = Buffer.alloc(length);
	const bytes = readSync(fd, buffer, 0, length, position);
	if (bytes !== length) throw new Error('Unexpected end of asar archive');
	return buffer;
}

// Archive layout (chromium-pickle): [4: 4][4: header pickle size][4: json payload size][4: json length][json][files…]
export function readAsarFile(archivePath: string, filePath: string): Buffer {
	const fd = openSync(archivePath, 'r');
	try {
		const prefix = read(fd, 16, 0);
		const headerPickleSize = prefix.readUInt32LE(4);
		const jsonLength = prefix.readUInt32LE(12);
		const header = JSON.parse(read(fd, jsonLength, 16).toString('utf8')) as AsarFile;

		let node: AsarFile | undefined = header;
		for (const part of filePath.split('/')) node = node?.files?.[part];
		if (!node || node.offset === undefined || node.size === undefined) {
			throw new Error(`${filePath} not found in ${archivePath}`);
		}
		if (node.unpacked) throw new Error(`${filePath} is unpacked, read it from app.asar.unpacked`);

		return read(fd, node.size, 8 + headerPickleSize + Number(node.offset));
	} finally {
		closeSync(fd);
	}
}

export function readAsarJson(archivePath: string, filePath: string): unknown {
	return JSON.parse(readAsarFile(archivePath, filePath).toString('utf8'));
}

export function writeAsar(files: Record<string, string>): Buffer {
	const contents: Buffer[] = [];
	const root: AsarFile = { files: {} };
	let offset = 0;

	for (const [path, text] of Object.entries(files)) {
		const data = Buffer.from(text, 'utf8');
		const parts = path.split('/');
		let dir = root;
		for (const part of parts.slice(0, -1)) {
			dir.files![part] ??= { files: {} };
			dir = dir.files![part]!;
		}
		dir.files![parts.at(-1)!] = { offset: String(offset), size: data.length };
		contents.push(data);
		offset += data.length;
	}

	const json = Buffer.from(JSON.stringify(root), 'utf8');
	const padded = Math.ceil(json.length / 4) * 4;
	const prefix = Buffer.alloc(16);
	prefix.writeUInt32LE(4, 0);
	prefix.writeUInt32LE(padded + 8, 4);
	prefix.writeUInt32LE(padded + 4, 8);
	prefix.writeUInt32LE(json.length, 12);
	return Buffer.concat([prefix, json, Buffer.alloc(padded - json.length), ...contents]);
}
