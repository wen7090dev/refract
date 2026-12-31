import { definePlugin, type PluginSettings } from '../packages/core/src/plugins/types.ts';

const settings = {
	mentionWithShift: {
		type: 'boolean',
		label: 'Shift+Reply still mentions',
		description: 'Hold Shift when clicking Reply to mention the author anyway.',
		default: true,
	},
} as const;

let values: PluginSettings<typeof settings> | null = null;

export default definePlugin({
	id: 'no-reply-ping',
	name: 'NoReplyPing',
	description: 'Replies no longer mention the author by default.',
	authors: ['Refract contributors', 'TheKodeToad (original idea, Fluke)'],
	version: '1.0.1',
	settings,
	patches: [
		{
			find: 'handleReply:',
			module: 'fluxer_app/src/features/channel/components/MessageActionUtils.tsx',
			replacement: {
				match: /(handleReply:(\i)=>\{\i\(\i,\{suppressMention:)!!\2\?\.shiftKey/,
				replace: '$1!$self.shouldMention(!!$2?.shiftKey)',
			},
		},
	],

	shouldMention(shiftHeld: boolean): boolean {
		// Patched code stays in place until reload, so fall back to Fluxer's own behaviour when stopped.
		if (!values) return !shiftHeld;
		return shiftHeld && values.get('mentionWithShift');
	},

	start(context) {
		values = context.settings;
	},

	stop() {
		values = null;
	},
});
