import type { PatchDefinition } from '../patching/types.ts';
import { mountPluginList } from '../ui/settingsPanel.ts';
import type { Updater } from '../updates/updater.ts';
import { findByProps } from '../webpack/modules.ts';
import type { PluginManager } from './manager.ts';
import { definePlugin, type Plugin } from './types.ts';

interface ReactLike {
	createElement(type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]): unknown;
	useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
	useRef<T>(initial: T | null): { current: T | null };
}

const TAB_TYPE = 'refract';

export const settingsTabPatches: readonly PatchDefinition[] = [
	{
		find: 'type:"applications",category:"developer"',
		module: 'fluxer_app/src/features/user/components/settings_utils/SettingsConstants.tsx',
		replacement: [
			{ match: /\{type:"applications",category:"developer"/, replace: '$self.tabDescriptor(),$&' },
			{ match: /case"developer":/, replace: `case"${TAB_TYPE}":return"Refract";$&` },
		],
	},
	{
		find: /desktop_settings:[\w$.]+,advanced_settings:/,
		module: 'fluxer_app/src/features/user/components/settings_utils/DesktopSettingsTabs.ts',
		replacement: { match: /advanced_settings:[\w$.]+,/, replace: `$&${TAB_TYPE}:$self.SettingsTab,` },
	},
];

let react: ReactLike | undefined;
function getReact(): ReactLike {
	react ??= findByProps<ReactLike>('createElement', 'useEffect', 'useRef');
	if (!react) throw new Error('React is not loaded yet');
	return react;
}

interface IconProps {
	size?: number | string;
	className?: string;
}

function PlugIcon({ size = 20, className }: IconProps) {
	const { createElement } = getReact();
	return createElement(
		'svg',
		{
			width: size,
			height: size,
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			strokeWidth: 2,
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
			className,
			'aria-hidden': true,
		},
		createElement('path', { d: 'M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0V7ZM12 17v5' }),
	);
}

export function createSettingsTab(manager: PluginManager, updater: Updater): Plugin {
	function SettingsTab() {
		const { createElement, useEffect, useRef } = getReact();
		const ref = useRef<HTMLDivElement>(null);
		useEffect(() => (ref.current ? mountPluginList(ref.current, manager, updater) : undefined), []);

		return createElement(
			'div',
			{ className: 'refract-tab' },
			createElement(
				'p',
				{ className: 'refract-muted refract-intro' },
				'Plugins run inside Fluxer and can act as you. Only install plugins you trust.',
			),
			createElement('div', { ref }),
		);
	}

	return definePlugin({
		id: 'settings-tab',
		name: 'Settings tab',
		description: 'Adds Refract to Fluxer user settings.',
		authors: ['Refract contributors'],
		version: updater.version,
		required: true,
		patches: settingsTabPatches,
		tabDescriptor: () => ({ type: TAB_TYPE, category: TAB_TYPE, label: 'Plugins', icon: PlugIcon }),
		SettingsTab,
	}) as Plugin;
}
