import { definePlugin } from '../packages/core/src/plugins/types.ts';

interface ReadStatesStore {
	getChannelIds(): Iterable<string>;
	hasUnread(channelId: string): boolean;
	lastMessageId(channelId: string): string | null;
	handleBulkChannelAck(entries: Array<{ channelId: string; messageId: string }>): void;
	flushPendingAcks(): Promise<void>;
}

// A MobX store: anyGuildUnread is a computed getter today, but read it either way.
interface GuildReadStateStore {
	anyGuildUnread: boolean | (() => boolean);
}

const READ_STATES = 'fluxer_app/src/features/read_state/state/ReadStates.ts';
const GUILD_READ_STATE = 'fluxer_app/src/features/guild/state/GuildReadState.ts';
const DIVIDER = '[data-flx="app.guilds-layout.guild-list-divider.guild-divider-slot"]';
const BATCH = 100;
const STYLE_ID = 'refract-read-all-style';
const CSS = `
.refract-read-all { display: grid; place-items: center; width: 48px; height: 48px; margin: 4px auto; border: 0; border-radius: 50%;
  background: var(--background-secondary, #2b2d33); color: var(--status-online, #23a55a); cursor: pointer;
  transition: border-radius 0.15s ease, background-color 0.15s ease; }
.refract-read-all:hover, .refract-read-all:focus-visible { border-radius: 16px; background: var(--status-online, #23a55a); color: #fff; }
.refract-read-all:disabled { opacity: 0.5; cursor: progress; }
`;
const ICON = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12.5 6.5 17 15 8"/><path d="M10 15.5 11.5 17 21 7.5"/></svg>`;

async function ackEverything(store: ReadStatesStore): Promise<number> {
	const entries: Array<{ channelId: string; messageId: string }> = [];
	for (const channelId of store.getChannelIds()) {
		const messageId = store.hasUnread(channelId) ? store.lastMessageId(channelId) : null;
		if (messageId) entries.push({ channelId, messageId });
	}
	// Same batches as Fluxer's own "mark as read" so the server sees ordinary requests.
	for (let index = 0; index < entries.length; index += BATCH) {
		store.handleBulkChannelAck(entries.slice(index, index + BATCH));
		await store.flushPendingAcks();
	}
	return entries.length;
}

export default definePlugin({
	id: 'read-all',
	name: 'ReadAll',
	description: 'Adds a button above your communities that marks every channel as read.',
	authors: ['Refract contributors'],
	version: '1.0.0',
	settings: {
		confirm: { type: 'boolean', label: 'Ask before marking everything as read', default: false },
	},

	async start({ modules, logger, settings, onStop }) {
		let stopped = false;
		onStop(() => {
			stopped = true;
		});
		const store = await modules
			.waitFor(() => modules.storeOf<ReadStatesStore>(READ_STATES), 15_000)
			.catch(() => modules.findByProps<ReadStatesStore>('handleBulkChannelAck', 'flushPendingAcks') ?? null);
		const guilds = modules.storeOf<GuildReadStateStore>(GUILD_READ_STATE) ?? modules.findByProps<GuildReadStateStore>('anyGuildUnread', 'guildIsUnread');
		const anyUnread = (): boolean => {
			const value = guilds?.anyGuildUnread;
			return typeof value === 'function' ? value.call(guilds) : value !== false;
		};
		if (stopped) return;
		if (!store) {
			logger.warn('ReadStates store not found, Fluxer probably changed');
			return;
		}

		const style = Object.assign(document.createElement('style'), { id: STYLE_ID, textContent: CSS });
		document.head.append(style);
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'refract-read-all';
		button.innerHTML = ICON;
		button.title = 'Mark everything as read';
		button.setAttribute('aria-label', 'Mark everything as read');
		button.addEventListener('click', () => {
			if (settings.get('confirm') && !confirm('Mark every channel in every community as read?')) return;
			button.disabled = true;
			ackEverything(store)
				.then((count) => logger.info(`marked ${count} channel(s) as read`))
				.catch((error: unknown) => logger.error('could not mark everything as read', error))
				.finally(() => {
					button.disabled = false;
				});
		});

		const place = (): void => {
			const divider = document.querySelector(DIVIDER);
			if (!divider || !anyUnread()) {
				button.remove();
				return;
			}
			if (button.previousElementSibling !== divider) divider.after(button);
		};
		place();
		const timer = setInterval(place, 1000);
		onStop(() => {
			clearInterval(timer);
			button.remove();
			style.remove();
		});
	},
});
