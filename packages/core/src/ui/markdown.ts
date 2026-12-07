// Just enough Markdown for GitHub release notes. Everything becomes text nodes, never HTML,
// so nothing in a release body can run in the page.

export type Inline =
	| { type: 'text'; text: string }
	| { type: 'bold'; text: string }
	| { type: 'code'; text: string }
	| { type: 'link'; text: string; href: string };

export type Block =
	| { type: 'heading'; level: number; content: Inline[] }
	| { type: 'paragraph'; content: Inline[] }
	| { type: 'list'; items: Inline[][] };

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|(https:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

export function parseInline(text: string): Inline[] {
	const parts: Inline[] = [];
	let last = 0;
	for (const match of text.matchAll(INLINE)) {
		const index = match.index;
		if (index > last) parts.push({ type: 'text', text: text.slice(last, index) });
		const [, bold, code, label, href, url] = match;
		if (bold !== undefined) parts.push({ type: 'bold', text: bold });
		else if (code !== undefined) parts.push({ type: 'code', text: code });
		else if (label !== undefined && href !== undefined) parts.push({ type: 'link', text: label, href });
		else if (url !== undefined) parts.push({ type: 'link', text: shortUrl(url), href: url });
		last = index + match[0].length;
	}
	if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
	return parts;
}

// GitHub's generated notes end with long compare and pull request URLs; the readable part is enough.
function shortUrl(url: string): string {
	const github = /^https:\/\/github\.com\/[^/]+\/[^/]+\/(pull|issues|compare)\/(.+)$/.exec(url);
	if (github?.[1] === 'compare') return github[2]!;
	if (github) return `#${github[2]}`;
	return url.replace(/^https:\/\//, '');
}

export function parseMarkdown(source: string): Block[] {
	const blocks: Block[] = [];
	let paragraph: string[] = [];
	let list: Inline[][] | null = null;

	const flush = (): void => {
		if (paragraph.length) blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' ')) });
		if (list) blocks.push({ type: 'list', items: list });
		paragraph = [];
		list = null;
	};

	for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
		const line = raw.trim();
		const heading = /^(#{1,6})\s+(.*)$/.exec(line);
		const item = /^[-*+]\s+(.*)$/.exec(line);
		if (!line) {
			flush();
		} else if (heading) {
			flush();
			blocks.push({ type: 'heading', level: heading[1]!.length, content: parseInline(heading[2]!) });
		} else if (item) {
			if (paragraph.length) flush();
			list ??= [];
			list.push(parseInline(item[1]!));
		} else if (list) {
			const previous = list[list.length - 1]!;
			previous.push({ type: 'text', text: ' ' }, ...parseInline(line));
		} else {
			paragraph.push(line);
		}
	}
	flush();
	return blocks;
}

function renderInline(parts: readonly Inline[]): Node[] {
	return parts.map((part) => {
		switch (part.type) {
			case 'text':
				return document.createTextNode(part.text);
			case 'bold': {
				const node = document.createElement('strong');
				node.textContent = part.text;
				return node;
			}
			case 'code': {
				const node = document.createElement('code');
				node.textContent = part.text;
				return node;
			}
			case 'link': {
				const node = document.createElement('a');
				node.href = part.href;
				node.target = '_blank';
				node.rel = 'noreferrer noopener';
				node.textContent = part.text;
				return node;
			}
		}
	});
}

export function renderMarkdown(source: string): DocumentFragment {
	const fragment = document.createDocumentFragment();
	for (const block of parseMarkdown(source)) {
		if (block.type === 'heading') {
			const node = document.createElement(block.level <= 2 ? 'h3' : 'h4');
			node.append(...renderInline(block.content));
			fragment.append(node);
		} else if (block.type === 'paragraph') {
			const node = document.createElement('p');
			node.append(...renderInline(block.content));
			fragment.append(node);
		} else {
			const node = document.createElement('ul');
			for (const item of block.items) {
				const li = document.createElement('li');
				li.append(...renderInline(item));
				node.append(li);
			}
			fragment.append(node);
		}
	}
	return fragment;
}
