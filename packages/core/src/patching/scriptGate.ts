export type Transform = (source: string, url: string) => string;

export interface ScriptGateOptions {
	isAppChunk: (url: URL) => boolean;
	transform: Transform;
}

const handled = new WeakSet<HTMLScriptElement>();

export function isAssetChunk(url: URL): boolean {
	return /\/assets\/[^/]+\.js$/.test(url.pathname);
}

function scriptUrl(script: HTMLScriptElement): URL | null {
	const src = script.getAttribute('src');
	if (!src) return null;
	try {
		return new URL(src, document.baseURI);
	} catch {
		return null;
	}
}

async function patchedBlobUrl(url: URL, transform: Transform): Promise<string | null> {
	const response = await fetch(url, { credentials: url.origin === location.origin ? 'same-origin' : 'omit' });
	if (!response.ok) throw new Error(`HTTP ${response.status} for ${url.href}`);
	const original = await response.text();
	const patched = transform(original, url.href);
	if (patched === original) return null;
	const body = `${patched}\n//# sourceURL=${url.href}`;
	return URL.createObjectURL(new Blob([body], { type: 'text/javascript' }));
}

function cloneScript(from: HTMLScriptElement, src: string, keepIntegrity: boolean): HTMLScriptElement {
	const script = document.createElement('script');
	for (const { name, value } of Array.from(from.attributes)) {
		if (name === 'src' || name === 'type') continue;
		if (name === 'integrity' && !keepIntegrity) continue;
		script.setAttribute(name, value);
	}
	script.type = from.dataset.refractType ?? 'text/javascript';
	if (from.nonce) script.nonce = from.nonce;
	script.async = false;
	script.src = src;
	handled.add(script);
	return script;
}

function loadInOrder(script: HTMLScriptElement, parent: Node): Promise<void> {
	return new Promise((resolve) => {
		script.addEventListener('load', () => resolve(), { once: true });
		script.addEventListener('error', () => resolve(), { once: true });
		parent.appendChild(script);
	});
}

// Parser-inserted entry scripts are neutralised before they run (same trick as the "yett" library),
// then re-inserted one by one once their patched copy is ready. Dynamic chunks go through appendChild.
export function installScriptGate({ isAppChunk, transform }: ScriptGateOptions): void {
	const queue: Array<{ original: HTMLScriptElement; url: URL; blob: Promise<string | null> }> = [];
	let draining = false;

	const drain = async (): Promise<void> => {
		if (draining) return;
		draining = true;
		while (queue.length > 0) {
			const item = queue.shift()!;
			const parent = item.original.parentNode ?? document.head;
			let blob: string | null = null;
			try {
				blob = await item.blob;
			} catch (error) {
				console.error('[Refract] could not patch', item.url.href, error);
			}
			const replacement = cloneScript(item.original, blob ?? item.url.href, blob === null);
			item.original.remove();
			await loadInOrder(replacement, parent);
		}
		draining = false;
	};

	const observer = new MutationObserver((records) => {
		for (const record of records) {
			for (const node of Array.from(record.addedNodes)) {
				if (!(node instanceof HTMLScriptElement) || handled.has(node)) continue;
				const url = scriptUrl(node);
				if (!url || !isAppChunk(url)) continue;

				handled.add(node);
				node.dataset.refractType = node.type || 'text/javascript';
				node.type = 'javascript/blocked';
				node.addEventListener('beforescriptexecute', (event) => event.preventDefault(), { once: true });
				queue.push({ original: node, url, blob: patchedBlobUrl(url, transform) });
				void drain();
			}
		}
	});
	// documentElement can still be null this early (Electron preload), the document itself never is.
	observer.observe(document, { childList: true, subtree: true });
	document.addEventListener('DOMContentLoaded', () => observer.disconnect(), { once: true });

	const intercept = <T extends Node>(node: T, insert: () => void): boolean => {
		if (!(node instanceof HTMLScriptElement) || handled.has(node)) return false;
		const url = scriptUrl(node);
		if (!url || !isAppChunk(url)) return false;

		handled.add(node);
		patchedBlobUrl(url, transform)
			.then((blob) => {
				if (blob) {
					node.removeAttribute('integrity');
					node.src = blob;
				}
			})
			.catch((error: unknown) => console.error('[Refract] could not patch', url.href, error))
			.finally(insert);
		return true;
	};

	const nativeAppend = Node.prototype.appendChild;
	const nativeInsertBefore = Node.prototype.insertBefore;

	Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
		if (intercept(node, () => nativeAppend.call(this, node))) return node;
		return nativeAppend.call(this, node) as T;
	};

	Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, child: Node | null): T {
		const insert = (): void => {
			if (child && child.parentNode !== this) nativeAppend.call(this, node);
			else nativeInsertBefore.call(this, node, child);
		};
		if (intercept(node, insert)) return node;
		return nativeInsertBefore.call(this, node, child) as T;
	};
}
