import { definePlugin } from '../packages/core/src/plugins/types.ts';

let active = false;

export default definePlugin({
	id: 'silent-typing',
	name: 'SilentTyping',
	description: 'Other people no longer see "… is typing" while you write. You still see it for yourself.',
	authors: ['Refract contributors'],
	version: '1.0.0',
	patches: [
		{
			find: 'Failed to send typing indicator to channel',
			module: 'fluxer_app/src/features/typing/rolling/RollingTypingSender.ts',
			replacement: { match: /async postTyping\(\i\)\{/, replace: '$&if($self.isActive())return;' },
		},
	],

	isActive(): boolean {
		return active;
	},

	start() {
		active = true;
	},

	stop() {
		active = false;
	},
});
