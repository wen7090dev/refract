import { Patcher } from '../patcher.ts';
import type { PatchReport, PluginPatch } from '../patching/types.ts';
import { isRecord, readJson, writeJson } from '../storage.ts';
import { modules } from '../webpack/modules.ts';
import { openDialog } from '../ui/dialog.ts';
import { toast } from '../ui/toast.ts';
import { createPluginData } from './data.ts';
import { createHookDispatcher, HOOK_NAMES, hookPatches, HOOKS_ID, type HookName, type HookRunner } from './hooks.ts';
import { createSettings } from './settings.ts';
import type { Plugin, PluginContext, PluginLogger, PluginSettings, ScopedPatcher, SettingsSchema } from './types.ts';

const ID_PATTERN = /^[a-z][a-z0-9-]{1,40}$/;

export interface PluginState {
	plugin: Plugin;
	enabled: boolean;
	running: boolean;
	needsReload: boolean;
	reports: PatchReport[];
	error: string | null;
	/** A patch no longer matches Fluxer: the plugin stays off until it is updated. */
	broken: boolean;
}

function createLogger(id: string): PluginLogger {
	const tag = `[Refract:${id}]`;
	return {
		info: (...args) => console.info(tag, ...args),
		warn: (...args) => console.warn(tag, ...args),
		error: (...args) => console.error(tag, ...args),
	};
}

export class PluginManager {
	readonly patcher = new Patcher();
	private readonly states = new Map<string, PluginState>();
	private readonly contexts = new Map<string, PluginContext>();
	private readonly cleanups = new Map<string, Array<() => void>>();
	private readonly choices: Record<string, unknown> = readJson('plugins', isRecord, {});
	private readonly enabledAtBoot = new Set<string>();
	private readonly listeners = new Set<() => void>();
	private readonly dispatcher = createHookDispatcher((...args) => this.runHook(...args)) as unknown as Plugin;
	private started = false;
	/** Safe mode: every plugin that is not part of Refract stays off for this session, whatever was chosen. */
	readonly safeMode: boolean;

	constructor(options: { safeMode?: boolean } = {}) {
		this.safeMode = options.safeMode === true;
	}

	register(plugin: Plugin): void {
		if (!ID_PATTERN.test(plugin.id) || plugin.id === HOOKS_ID) throw new Error(`Invalid plugin id "${plugin.id}"`);
		if (this.states.has(plugin.id)) throw new Error(`Plugin "${plugin.id}" is already registered`);

		const choice = this.choices[plugin.id];
		const chosen = typeof choice === 'boolean' ? choice : plugin.enabledByDefault === true;
		const enabled = plugin.required === true || (!this.safeMode && chosen);
		if (enabled && !this.started) this.enabledAtBoot.add(plugin.id);

		this.states.set(plugin.id, { plugin, enabled, running: false, needsReload: false, reports: [], error: null, broken: false });
		if (this.started && enabled) void this.start(plugin.id);
		this.emit();
	}

	list(): PluginState[] {
		return [...this.states.values()];
	}

	get(id: string): PluginState | undefined {
		return this.states.get(id);
	}

	settingsOf(id: string): PluginSettings<SettingsSchema> {
		const state = this.states.get(id);
		if (!state) throw new Error(`Unknown plugin "${id}"`);
		return this.context(state.plugin).settings;
	}

	self(id: string): Plugin | undefined {
		return id === HOOKS_ID ? this.dispatcher : this.states.get(id)?.plugin;
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	bootPatches(): PluginPatch[] {
		const patches: PluginPatch[] = [];
		const hooks = new Set<HookName>();
		for (const state of this.states.values()) {
			if (!this.enabledAtBoot.has(state.plugin.id)) continue;
			for (const patch of state.plugin.patches ?? []) patches.push({ ...patch, pluginId: state.plugin.id });
			for (const name of HOOK_NAMES) if (state.plugin.hooks?.[name]) hooks.add(name);
		}
		for (const name of hooks) for (const patch of hookPatches(name)) patches.push({ ...patch, pluginId: HOOKS_ID });
		return patches;
	}

	recordReports(reports: readonly PatchReport[]): void {
		for (const report of reports.flatMap((entry) => this.perPlugin(entry))) {
			const state = this.states.get(report.pluginId);
			state?.reports.push(report);
			if (report.status === 'applied' || !state) continue;
			console.warn(`[Refract:${report.pluginId}] patch ${report.status}: ${report.find}`, report.error ?? '');
			// A patch marked `all` may legitimately miss some of its matches.
			const patch = state.plugin.patches?.find((candidate) => String(candidate.find) === report.find);
			if (patch?.all || state.plugin.required) continue;
			// Running with only part of its patches is how a plugin breaks Fluxer: keep it off instead.
			state.broken = true;
			if (state.running) this.stop(report.pluginId);
		}
		this.emit();
	}

	async startAll(): Promise<void> {
		this.started = true;
		// In parallel: a plugin waiting for a lazily loaded module must not hold the others back.
		await Promise.all(
			this.list()
				.filter((state) => state.enabled)
				.map((state) => this.start(state.plugin.id)),
		);
	}

	async setEnabled(id: string, enabled: boolean): Promise<void> {
		const state = this.states.get(id);
		if (!state || state.enabled === enabled || state.plugin.required) return;

		state.enabled = enabled;
		this.choices[id] = enabled;
		writeJson('plugins', this.choices);
		if ((state.plugin.patches?.length ?? 0) > 0 || HOOK_NAMES.some((name) => state.plugin.hooks?.[name])) {
			state.needsReload = enabled !== this.enabledAtBoot.has(id);
		}

		if (enabled) await this.start(id);
		else this.stop(id);
		this.emit();
	}

	async runAction(id: string, index: number): Promise<void> {
		const state = this.states.get(id);
		const action = state?.plugin.actions?.[index];
		if (!state?.running || !action) return;
		try {
			await action.run(this.context(state.plugin));
		} catch (error) {
			console.error(`[Refract:${id}] action "${action.label}" failed`, error);
		}
	}

	/** A hook's patch is shared: its report goes to every plugin that relies on it. */
	private perPlugin(report: PatchReport): PatchReport[] {
		if (report.pluginId !== HOOKS_ID) return [report];
		const name = HOOK_NAMES.find((candidate) => hookPatches(candidate).some((patch) => String(patch.find) === report.find));
		if (!name) return [];
		return this.list()
			.filter((state) => this.enabledAtBoot.has(state.plugin.id) && state.plugin.hooks?.[name])
			.map((state) => ({ ...report, pluginId: state.plugin.id }));
	}

	private readonly runHook: HookRunner = (name, event, accept, apply) => {
		for (const state of this.states.values()) {
			const hook = state.running ? (state.plugin.hooks?.[name] as ((event: object, context: PluginContext) => unknown) | undefined) : undefined;
			if (!hook) continue;
			try {
				const result: unknown = hook.call(state.plugin.hooks, event(), this.context(state.plugin));
				if (accept(result)) apply(result);
			} catch (error) {
				// Fluxer is waiting for an answer: skip this plugin rather than break the action.
				console.error(`[Refract:${state.plugin.id}] hook "${name}" threw`, error);
			}
		}
	};

	private context(plugin: Plugin): PluginContext {
		const existing = this.contexts.get(plugin.id);
		if (existing) return existing;

		const owner = plugin.id;
		const patcher: ScopedPatcher = {
			before: (target, method, callback) => this.patcher.before(owner, target, method, callback),
			after: (target, method, callback) => this.patcher.after(owner, target, method, callback),
			instead: (target, method, callback) => this.patcher.instead(owner, target, method, callback),
		};

		const context: PluginContext = {
			id: plugin.id,
			logger: createLogger(plugin.id),
			settings: createSettings<SettingsSchema>(plugin.id, plugin.settings ?? {}, () => this.emit()),
			patcher,
			modules,
			data: createPluginData(plugin.id),
			ui: { openDialog, toast },
			onStop: (cleanup) => {
				const list = this.cleanups.get(plugin.id) ?? [];
				list.push(cleanup);
				this.cleanups.set(plugin.id, list);
			},
		};
		this.contexts.set(plugin.id, context);
		return context;
	}

	private async start(id: string): Promise<void> {
		const state = this.states.get(id);
		if (!state || state.running || state.broken) return;
		try {
			state.running = true;
			await state.plugin.start?.call(state.plugin, this.context(state.plugin));
			state.error = null;
			// Disabled while an async start was still waiting: undo what start just set up.
			if (!state.enabled) this.stop(id);
		} catch (error) {
			state.error = String(error);
			console.error(`[Refract:${id}] failed to start`, error);
			this.stop(id);
		}
		this.emit();
	}

	private stop(id: string): void {
		const state = this.states.get(id);
		if (!state) return;
		try {
			if (state.running) state.plugin.stop?.call(state.plugin, this.context(state.plugin));
		} catch (error) {
			console.error(`[Refract:${id}] failed to stop`, error);
		}
		for (const cleanup of (this.cleanups.get(id) ?? []).reverse()) {
			try {
				cleanup();
			} catch (error) {
				console.error(`[Refract:${id}] cleanup threw`, error);
			}
		}
		this.cleanups.delete(id);
		this.patcher.unpatchAll(id);
		state.running = false;
	}

	private emit(): void {
		for (const listener of this.listeners) listener();
	}
}
