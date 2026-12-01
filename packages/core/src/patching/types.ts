export type Replacer = (match: string, ...groups: string[]) => string;

export interface Replacement {
	match: RegExp | string;
	replace: string | Replacer;
}

export interface PatchDefinition {
	find: string | RegExp;
	replacement: Replacement | readonly Replacement[];
	module?: string;
	all?: boolean;
}

export interface PluginPatch extends PatchDefinition {
	pluginId: string;
}

export interface PatchReport {
	pluginId: string;
	find: string;
	status: 'applied' | 'no-effect' | 'error';
	error?: string;
}
