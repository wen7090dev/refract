import { definePlugin, type PluginSettings } from '../packages/core/src/plugins/types.ts';

const settings = {
	format: {
		type: 'select',
		label: 'Format',
		default: 'at',
		options: [
			{ value: 'at', label: 'Nickname @username' },
			{ value: 'parens', label: 'Nickname (username)' },
		],
	},
	always: {
		type: 'boolean',
		label: 'Show even when they match',
		description: 'Also add the username when the nickname is the same.',
		default: false,
	},
} as const;

const NAME = '[data-flx="channel.user-message.message-author-name"]';
const CSS = `
.refract-username { margin-left: 4px; font-size: .8em; font-weight: 500; color: var(--text-tertiary, #949ba4); }
`;

export function usernameLabel(name: string, username: string, format: string, always: boolean): string | null {
	const user = username.trim();
	if (!user) return null;
	if (!always && name.trim().toLowerCase() === user.toLowerCase()) return null;
	return format === 'parens' ? `(${user})` : `@${user}`;
}

let values: PluginSettings<typeof settings> | null = null;

function label(article: HTMLElement): string | null {
	if (!values) return null;
	return usernameLabel(article.dataset.flxAuthorName ?? '', article.dataset.flxAuthorUsername ?? '', values.get('format'), values.get('always'));
}

function decorate(): void {
	for (const article of document.querySelectorAll<HTMLElement>('[role="article"][data-flx-author-username]')) {
		const name = article.querySelector<HTMLElement>(NAME);
		if (!name) continue;
		const text = label(article);
		const existing = name.querySelector<HTMLElement>(':scope > .refract-username');
		if (!text) {
			existing?.remove();
			continue;
		}
		if (existing?.textContent === text) continue;
		const span = existing ?? document.createElement('span');
		span.className = 'refract-username';
		span.textContent = text;
		if (!existing) name.append(span);
	}
}

export default definePlugin({
	id: 'show-me-your-name',
	name: 'ShowMeYourName',
	description: 'Shows the username next to the nickname in the chat.',
	authors: ['Refract contributors'],
	version: '1.0.0',
	settings,

	start({ settings: pluginSettings, onStop }) {
		values = pluginSettings;
		const style = Object.assign(document.createElement('style'), { id: 'refract-show-me-your-name', textContent: CSS });
		document.head.append(style);

		let timer = 0;
		const schedule = (): void => {
			timer ||= window.setTimeout(() => {
				timer = 0;
				decorate();
			}, 100);
		};
		const observer = new MutationObserver(schedule);
		observer.observe(document.body, { childList: true, subtree: true });
		const unsubscribe = pluginSettings.onChange(schedule);
		decorate();

		onStop(() => {
			values = null;
			observer.disconnect();
			unsubscribe();
			clearTimeout(timer);
			style.remove();
			for (const span of document.querySelectorAll('.refract-username')) span.remove();
		});
	},
});
