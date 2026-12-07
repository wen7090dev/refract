import { isRecord, type NativeUpdates, readJson, writeJson } from '../storage.ts';
import { pickUpdate, type ReleaseInfo, type UpdateChannel } from './version.ts';

export interface UpdatePrefs {
	channel: UpdateChannel;
	autoCheck: boolean;
	dismissed: string | null;
}

export type UpdateStatus = 'idle' | 'checking' | 'up-to-date' | 'available' | 'installing' | 'installed' | 'error';

export interface UpdateState {
	status: UpdateStatus;
	available: ReleaseInfo | null;
	error: string | null;
	/** Which step the error comes from, so the settings tab does not call a failed install a failed check. */
	failedStep: 'check' | 'install' | null;
	lastChecked: number | null;
}

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_CHECK_AFTER_MS = 20_000;
const BRIDGE_TIMEOUT_MS = 20_000;

function isPrefs(value: unknown): value is Partial<UpdatePrefs> {
	return isRecord(value);
}

// The extension cannot reach GitHub from the page (Fluxer's CSP), so a small isolated script does it.
function bridgeReleases(): Promise<ReleaseInfo[]> {
	return new Promise((resolve, reject) => {
		const id = Math.random().toString(36).slice(2);
		const timer = setTimeout(() => {
			window.removeEventListener('message', onMessage);
			reject(new Error('No answer from the extension'));
		}, BRIDGE_TIMEOUT_MS);
		const onMessage = (event: MessageEvent): void => {
			const data: unknown = event.data;
			if (event.source !== window || !isRecord(data) || data.refract !== 'releases-response' || data.id !== id) return;
			clearTimeout(timer);
			window.removeEventListener('message', onMessage);
			if (Array.isArray(data.releases)) resolve(data.releases as ReleaseInfo[]);
			else reject(new Error(typeof data.error === 'string' ? data.error : 'Update check failed'));
		};
		window.addEventListener('message', onMessage);
		window.postMessage({ refract: 'releases-request', id }, location.origin);
	});
}

function nativeUpdates(): NativeUpdates | null {
	return globalThis.RefractNative?.updates ?? null;
}

export class Updater {
	readonly version: string;
	readonly downloadUrl: string;
	private prefsValue: UpdatePrefs;
	private stateValue: UpdateState = { status: 'idle', available: null, error: null, failedStep: null, lastChecked: null };
	private readonly listeners = new Set<() => void>();
	private timer: ReturnType<typeof setInterval> | null = null;

	constructor(version: string, repo: string) {
		this.version = version;
		this.downloadUrl = `https://github.com/${repo}/releases`;
		const stored = readJson('updates', isPrefs, {});
		// Someone running a beta build gets beta updates until they choose otherwise.
		const defaultChannel: UpdateChannel = version.includes('-') ? 'beta' : 'stable';
		this.prefsValue = {
			channel: stored.channel === 'beta' || stored.channel === 'stable' ? stored.channel : defaultChannel,
			autoCheck: stored.autoCheck !== false,
			dismissed: typeof stored.dismissed === 'string' ? stored.dismissed : null,
		};
	}

	get prefs(): Readonly<UpdatePrefs> {
		return this.prefsValue;
	}

	get state(): Readonly<UpdateState> {
		return this.stateValue;
	}

	/** True on desktop, where Refract can replace its own files. The extension can only link to the release. */
	get canInstall(): boolean {
		return nativeUpdates() !== null;
	}

	get supported(): boolean {
		return nativeUpdates() !== null || document.documentElement.dataset.refractBridge === '1';
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	setPrefs(changes: Partial<UpdatePrefs>): void {
		const channelChanged = changes.channel !== undefined && changes.channel !== this.prefsValue.channel;
		this.prefsValue = { ...this.prefsValue, ...changes };
		writeJson('updates', this.prefsValue);
		this.emit();
		if (channelChanged) void this.check();
		if (changes.autoCheck !== undefined) this.schedule();
	}

	start(): void {
		setTimeout(() => {
			if (this.prefsValue.autoCheck) void this.check();
		}, FIRST_CHECK_AFTER_MS);
		this.schedule();
	}

	async check(): Promise<void> {
		if (this.stateValue.status === 'checking' || this.stateValue.status === 'installing') return;
		if (!this.supported) {
			this.update({ status: 'error', error: 'Update checks are not available here.', failedStep: 'check' });
			return;
		}
		this.update({ status: 'checking', error: null, failedStep: null });
		try {
			const native = nativeUpdates();
			const releases = native ? await native.releases() : await bridgeReleases();
			const available = pickUpdate(releases, this.version, this.prefsValue.channel);
			this.update({ status: available ? 'available' : 'up-to-date', available, lastChecked: Date.now() });
		} catch (error) {
			this.update({ status: 'error', error: error instanceof Error ? error.message : String(error), failedStep: 'check' });
		}
	}

	async install(): Promise<void> {
		const native = nativeUpdates();
		const target = this.stateValue.available;
		if (!native || !target || this.stateValue.status === 'installing') return;
		this.update({ status: 'installing', error: null, failedStep: null });
		try {
			await native.install(target.version);
			this.update({ status: 'installed' });
		} catch (error) {
			this.update({ status: 'error', error: error instanceof Error ? error.message : String(error), failedStep: 'install' });
		}
	}

	private schedule(): void {
		if (this.timer) clearInterval(this.timer);
		this.timer = this.prefsValue.autoCheck ? setInterval(() => void this.check(), CHECK_EVERY_MS) : null;
	}

	private update(changes: Partial<UpdateState>): void {
		this.stateValue = { ...this.stateValue, ...changes };
		this.emit();
	}

	private emit(): void {
		for (const listener of this.listeners) listener();
	}
}
