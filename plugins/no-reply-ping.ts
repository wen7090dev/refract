import { definePlugin } from '../packages/core/src/plugins/types.ts';

const settings = {
	mentionWithShift: {
		type: 'boolean',
		label: 'Shift+Reply still mentions',
		description: 'Hold Shift when clicking Reply to mention the author anyway.',
		default: true,
	},
} as const;

export default definePlugin({
	id: 'no-reply-ping',
	name: 'NoReplyPing',
	description: 'Replies no longer mention the author by default.',
	authors: ['Refract contributors', 'TheKodeToad (original idea, Fluke)'],
	version: '1.1.0',
	settings,
	hooks: {
		reply: ({ shiftKey }, { settings: values }) => shiftKey && values.get('mentionWithShift'),
	},
});
