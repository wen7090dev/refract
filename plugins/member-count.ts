import { definePlugin } from '../packages/core/src/plugins/types.ts';

interface GuildCounts {
	memberCount: number;
	onlineCount: number;
}

interface GuildCountStore {
	getCounts(guildId: string): GuildCounts | null;
}

const GUILD_NAME = '[data-flx="app.guild-header.guild-name"]';
const STYLE_ID = 'refract-member-count-style';
const CSS = `
.refract-member-count { display: flex; gap: 10px; margin-top: 2px; font-size: 12px; font-weight: 500; line-height: 16px;
  color: var(--text-secondary, #b5bac1); white-space: nowrap; overflow: hidden; }
.refract-member-count span { display: inline-flex; align-items: center; gap: 4px; }
.refract-member-count span::before { content: ""; width: 8px; height: 8px; border-radius: 50%; }
.refract-member-count .online::before { background: var(--status-online, #23a55a); }
.refract-member-count .total::before { background: var(--text-tertiary, #80848e); }
`;

function currentGuildId(): string | null {
	const match = /^\/channels\/(\d+)\//.exec(location.pathname);
	return match?.[1] ?? null;
}

export default definePlugin({
	id: 'member-count',
	name: 'MemberCount',
	description: 'Shows how many members are online, and in total, under the community name.',
	authors: ['Refract contributors', 'TheKodeToad (original idea, Fluke)'],
	version: '1.0.0',

	async start({ modules, logger, onStop }) {
		let stopped = false;
		onStop(() => {
			stopped = true;
		});
		// storeOf is a cheap lookup; the props scan is the fallback for the web app, which has no module map.
		const store = await modules
			.waitFor(() => modules.storeOf<GuildCountStore>('fluxer_app/src/features/guild/state/GuildCount.ts'), 15_000)
			.catch(() => modules.findByProps<GuildCountStore>('getCounts') ?? null);
		if (stopped) return;
		if (!store) {
			logger.warn('GuildCount store not found, Fluxer probably changed');
			return;
		}

		const style = Object.assign(document.createElement('style'), { id: STYLE_ID, textContent: CSS });
		document.head.append(style);
		const format = new Intl.NumberFormat(document.documentElement.lang || undefined);
		let row: HTMLElement | null = null;

		const update = (): void => {
			const guildId = currentGuildId();
			const name = document.querySelector<HTMLElement>(GUILD_NAME);
			const counts = guildId ? store.getCounts(guildId) : null;
			if (!name || !counts) {
				row?.remove();
				return;
			}
			if (!row || row.previousElementSibling !== name) {
				row?.remove();
				row = document.createElement('div');
				row.className = 'refract-member-count';
				row.append(document.createElement('span'), document.createElement('span'));
				row.children[0]!.className = 'online';
				row.children[1]!.className = 'total';
				name.after(row);
			}
			const online = `${format.format(counts.onlineCount)} online`;
			const total = `${format.format(counts.memberCount)} ${counts.memberCount === 1 ? 'member' : 'members'}`;
			if (row.children[0]!.textContent !== online) row.children[0]!.textContent = online;
			if (row.children[1]!.textContent !== total) row.children[1]!.textContent = total;
		};

		update();
		const timer = setInterval(update, 1500);
		onStop(() => {
			clearInterval(timer);
			row?.remove();
			style.remove();
		});
	},
});
