import { definePlugin } from '../packages/core/src/plugins/types.ts';

export default definePlugin({
	id: 'silent-typing',
	name: 'SilentTyping',
	description: 'Other people no longer see "… is typing" while you write. You still see it for yourself.',
	authors: ['Refract contributors'],
	version: '1.1.0',
	hooks: {
		typing: () => false,
	},
});
