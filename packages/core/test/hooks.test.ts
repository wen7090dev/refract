import { beforeEach, describe, expect, it, vi } from 'vitest';

let file: string | null = null;
vi.stubGlobal('RefractNative', {
	readSettings: () => file,
	writeSettings: (json: string) => {
		file = json;
		return true;
	},
});

const { writeJson } = await import('../src/storage.ts');
const { PluginManager } = await import('../src/plugins/manager.ts');
const { HOOK_NAMES, HOOK_PATCHES, hookPatches, HOOKS_ID } = await import('../src/plugins/hooks.ts');
type Dispatcher = ReturnType<typeof import('../src/plugins/hooks.ts').createHookDispatcher>;
type Hooks = import('../src/plugins/hooks.ts').FluxerHooks;

interface Element {
	type: unknown;
	props: Record<string, unknown>;
}

const jsx = (type: unknown, props: object): Element => ({ type, props: { ...props } });
const react = { jsx, jsxs: jsx, Fragment: 'fragment' };

const plugin = (id: string, hooks: Hooks) => ({ id, name: id, description: '', authors: [], version: '1', hooks });

async function started(plugins: Record<string, Hooks>) {
	writeJson('plugins', Object.fromEntries(Object.keys(plugins).map((id) => [id, true])));
	const manager = new PluginManager();
	for (const [id, hooks] of Object.entries(plugins)) manager.register(plugin(id, hooks));
	await manager.startAll();
	return { manager, call: manager.self(HOOKS_ID) as unknown as Dispatcher };
}

beforeEach(() => writeJson('plugins', {}));

describe('hooks', () => {
	it('behaves like Fluxer when no plugin listens', async () => {
		const { manager, call } = await started({});
		const message = { content: 'hi', nonce: '1' };
		expect(manager.bootPatches()).toEqual([]);
		expect(call.typing('1')).toBe(true);
		expect([call.reply(false), call.reply(true)]).toEqual([true, false]);
		expect(call.messageSend('1', message)).toBe(message);
		expect(call.messageEdit('1', '2', undefined)).toBeUndefined();
		expect([call.messageDelete('1', '2'), call.reaction('1', '2', { name: 'x' }, true), call.voiceJoin(null, '1'), call.sound('message')]).toEqual([
			true,
			true,
			true,
			true,
		]);
		const files = [new File([], 'a.png')];
		expect(call.fileUpload('1', files)).toBe(files);
		expect(call.messageRender({ id: '2', channelId: '1', content: 'hi' })).toBe('hi');
		expect(call.notification('title', 'body', undefined)).toEqual(['title', 'body']);
		expect(call.linkOpen('https://a.fr')).toBe('https://a.fr');
		expect(call.copyText('text')).toBe('text');
		const menu = { props: { user: {} } };
		expect(call.contextMenu(menu, react, 'group', 'item')).toBe(menu);
		expect([call.messageButtons({}, react, 'button'), call.composerButtons('1', react, 'button')]).toEqual([[], []]);
		expect([call.headerButtons({}, react, 'button'), call.headerButtons(null, react, 'button'), call.userAreaButtons(react, 'a', 'b')]).toEqual([[], null, []]);
		expect([
			call.channelRead({ channelId: '1' }, { messageId: '2' }),
			call.messagePin('1', '2', true),
			call.inviteAccept('code'),
			call.relationship({ kind: 'send', userId: '1' }),
			call.messageVisible({}),
		]).toEqual([true, true, true, true, true]);
		expect([call.status('idle'), call.displayName('Bob', '1', undefined, undefined), call.nameTag({}, 'Bob', react)]).toEqual(['idle', 'Bob', 'Bob']);
		const commands = [{ name: '/me' }];
		expect(call.commandList(commands)).toBe(commands);
		expect([call.command('1', '/me hi'), call.command('1', 'hi')]).toEqual([undefined, undefined]);
	});

	it('identifies each hook by a different piece of Fluxer', () => {
		const finds = HOOK_NAMES.flatMap(hookPatches).map((patch) => String(patch.find));
		expect(new Set(finds).size).toBe(finds.length);
	});

	it('tells plugins what Fluxer received, without login tokens', async () => {
		const seen: unknown[] = [];
		const { call } = await started({
			one: { event: (event) => void seen.push(event), channelSelect: (event) => void seen.push(event) },
		});
		call.event({ type: 'MESSAGE_CREATE', data: { id: '1' } });
		call.event({ type: 'AUTH_SESSION_CHANGE', data: { new_token: 'secret' } });
		call.channelSelect('@me', '5');
		expect(seen).toEqual([
			{ type: 'MESSAGE_CREATE', data: { id: '1' } },
			{ guildId: null, channelId: '5' },
		]);
	});

	it('lets plugins refuse or change what is about to happen', async () => {
		const { call } = await started({
			one: {
				reaction: ({ emoji, added }) => !(added && emoji.name === 'no'),
				linkOpen: ({ url }) => (url.includes('bad') ? false : `${url}?1`),
				notification: ({ title }) => (title === 'hide' ? false : { body: 'hidden' }),
				fileUpload: ({ files }) => files.slice(1),
				messageRender: ({ content, authorId }) => `${authorId}: ${content}`,
			},
			two: { linkOpen: () => true, notification: () => {} },
		});
		expect([call.reaction('1', '2', { name: 'no' }, true), call.reaction('1', '2', { name: 'no' }, false)]).toEqual([false, true]);
		expect([call.linkOpen('https://bad'), call.linkOpen('https://good')]).toEqual([null, 'https://good?1']);
		expect([call.notification('hide', 'b', null), call.notification('t', 'b', null)]).toEqual([null, ['t', 'hidden']]);
		expect(call.fileUpload('1', [new File([], 'a'), new File([], 'b')])).toMatchObject({ length: 1 });
		expect(call.messageRender({ id: '2', channelId: '1', content: 'hi', author: { id: '9' } })).toBe('9: hi');
	});

	it('adds menu items and buttons, and contains their errors', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const kinds: unknown[] = [];
		const { call } = await started({
			one: {
				contextMenu: ({ kind }) => {
					kinds.push(kind);
					return [
						{
							label: 'Go',
							danger: true,
							run: () => {
								throw new Error('oops');
							},
						},
					];
				},
				messageButtons: () => [{ label: 'Go', icon: 'M0 0', run: () => {} }],
			},
			broken: { contextMenu: () => [{ label: 'No action' }] as never, messageButtons: () => [{ label: 'No icon', run: () => {} }] as never },
		});
		const menu = { props: { user: {}, message: {} } };
		const result = call.contextMenu(menu, react, 'group', 'item') as Element;
		const [original, group] = result.props.children as [unknown, Element];
		expect(original).toBe(menu);
		expect(group.props.children).toHaveLength(1);
		const [item] = group.props.children as [Element];
		expect(item).toMatchObject({ type: 'item', props: { label: 'Go', danger: true, disabled: false } });
		(item.props.onSelect as () => void)();
		await Promise.resolve();
		expect(error).toHaveBeenCalled();
		expect(kinds).toEqual(['user']);
		expect(call.messageButtons({}, react, 'button')).toMatchObject([{ type: 'button', props: { label: 'Go' } }]);

		const other = { props: { onClose: () => {} } };
		expect(call.contextMenu(other, react, 'group', 'item')).toBe(other);
	});

	it('describes what is being done in the same words for every plugin', async () => {
		const seen: unknown[] = [];
		const watch = (event: object): boolean => {
			seen.push(event);
			return false;
		};
		const { call } = await started({ one: { channelRead: watch, relationship: watch } });
		expect(call.channelRead({ channelId: '1' }, { messageId: '2', isExplicitUserAction: true })).toBe(false);
		expect(call.relationship({ kind: 'send-by-tag', username: 'bob' })).toBe(false);
		call.relationship({ kind: 'block', userId: '3' });
		expect(seen).toEqual([
			{ channelId: '1', messageId: '2', manual: true },
			{ action: 'send', userId: null, username: 'bob' },
			{ action: 'block', userId: '3', username: null },
		]);
	});

	it('changes names, adds tags and only accepts a real status', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { call } = await started({
			one: { displayName: ({ name, userId }) => `${name}#${userId}`, nameTag: () => '@bob', status: () => 'online' },
			two: { nameTag: () => 'admin', status: (() => 'away') as never },
		});
		expect(call.displayName('Bob', '1', null, '5')).toBe('Bob#1');
		expect(call.status('idle')).toBe('online');
		const { children } = (call.nameTag({}, 'Bob', react) as Element).props as { children: [string, Element] };
		expect([children[0], children[1].props.children]).toEqual(['Bob', '@bob admin']);
	});

	it('runs the slash commands of plugins', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const ran: unknown[] = [];
		const { call } = await started({
			one: {
				commands: () => [
					{ name: 'say', description: 'Says it', run: ({ args }) => args.toUpperCase() },
					{ name: 'note', description: 'Keeps it', run: async (event) => void ran.push(event) },
					{
						name: 'fail',
						description: 'Fails',
						run: () => {
							throw new Error('oops');
						},
					},
				],
			},
			two: { commands: () => [{ name: 'not a name', description: '', run: () => {} }] },
		});
		expect(call.commandList([{ name: '/me' }])).toHaveLength(4);
		expect(call.commandList([])[0]).toEqual({ type: 'simple', name: '/say', content: '/say', description: 'Says it' });
		expect([call.command('1', '/SAY a\nb'), call.command('1', '/say'), call.command('1', '/sayit'), call.command('1', 'x /say')]).toEqual([
			'A\nB',
			null,
			undefined,
			undefined,
		]);
		expect(call.command('1', '/note  hello there')).toBeNull();
		expect(ran).toEqual([{ channelId: '1', args: 'hello there' }]);
		expect(call.command('1', '/fail')).toBeNull();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());
	});

	it('leaves everything else as it is when no plugin listens', async () => {
		const { call } = await started({});
		const open = vi.fn();
		call.messageDoubleClick({}, open)('event');
		expect(open).toHaveBeenCalledWith('event');
		expect([
			call.voiceLeave(),
			call.voiceToggle('mute', true),
			call.callStart('1', undefined),
			call.screenShare(),
			call.guildLeave('1'),
			call.messageBookmark('1', true),
			call.pollVote('1', '2', [1]),
			call.profileOpen('1'),
			call.mediaOpen([], 0),
			call.embedVisible({}, {}),
			call.userTyping('1', '2'),
			call.toast({ children: 'hi' }),
		]).toEqual(Array(12).fill(true));
		expect(call.incomingCalls(['1', '2'])).toEqual(['1', '2']);
		expect([call.nameColor({ user: { id: '1' }, guildId: '2' }), call.avatar('1'), call.timestamp(0, 'time')]).toEqual([null, null, null]);
		expect([call.windowTitle('Fluxer'), call.badge(-1), call.memberTag({ id: '1' }, null, 'Bob', react)]).toEqual(['Fluxer', -1, 'Bob']);
		expect([call.codeButtons('a', 'js', react), call.messageFooter({}, react), call.profileContent({}, react)]).toEqual([null, null, null]);
	});

	it('lets plugins change the rest of the app', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { call } = await started({
			one: {
				incomingCall: ({ channelId }) => channelId !== '1',
				nameColor: ({ userId }) => (userId === '1' ? 'red' : undefined),
				avatar: () => 'data:,',
				timestamp: ({ date, style }) => `${style} ${date}`,
				windowTitle: ({ title }) => title.replace('Fluxer', 'Work'),
				badge: ({ count }) => (count === -1 ? 0 : count),
				messageDoubleClick: () => false,
				codeButtons: ({ language }) => [{ label: String(language), icon: 'M0 0', run: () => {} }],
				messageFooter: () => 'below',
			},
			two: { badge: () => Number.NaN, nameColor: () => '', messageFooter: () => 'too' },
		});
		expect(call.incomingCalls(['1', '2'])).toEqual(['2']);
		expect([call.nameColor({ user: { id: '1' }, guildId: '2' }), call.nameColor({ user: { id: '3' }, guildId: '2' })]).toEqual(['red', null]);
		expect([call.avatar('1'), call.timestamp(new Date(5), 'relative')]).toEqual(['data:,', 'relative 5']);
		expect([call.windowTitle('Fluxer | x'), call.badge(-1), call.badge(3)]).toEqual(['Work | x', 0, 3]);
		const open = vi.fn();
		call.messageDoubleClick({}, open)('event');
		expect(open).not.toHaveBeenCalled();
		expect((call.codeButtons('a', '', react) as Element).props.children).toMatchObject([{ props: { title: 'null' } }]);
		const replaceChildren = vi.fn();
		const footer = call.messageFooter({}, react) as Element;
		(footer.props.ref as (host: unknown) => void)({ replaceChildren });
		(footer.props.ref as (host: unknown) => void)(null);
		expect(replaceChildren).toHaveBeenCalledExactlyOnceWith('below', 'too');
	});

	it('filters and rewrites what is drawn or saved', async () => {
		const { call } = await started({
			one: {
				messageForward: ({ channelIds, comment }) => channelIds.length < 2 && comment === null,
				draftSave: ({ content }) => content !== 'secret',
				noteSave: ({ note }) => note.trim(),
				soundboardPlay: ({ soundId }) => soundId !== '1',
				streamWatch: ({ channelId }) => channelId !== null,
				messageHighlight: ({ message, highlighted }) => highlighted || message.content === 'refract',
				attachmentVisible: ({ attachment }) => attachment.id !== '1',
				reactionVisible: ({ emoji, count }) => emoji.id === null && count > 1,
				spoiler: () => false,
				channelName: ({ name }) => name.toUpperCase(),
				channelVisible: ({ channel }) => channel.name !== 'off-topic',
				userStatus: ({ userId }) => (userId === '1' ? 'dnd' : undefined),
			},
			two: { userStatus: (() => 'invisible') as unknown as () => 'offline' },
		});
		const source = { channel_id: '1', message_id: '2' };
		expect([call.messageForward(['1'], source, ''), call.messageForward(['1', '2'], source), call.messageForward(['1'], source, 'hi')]).toEqual([true, false, false]);
		expect([call.draftSave('1', 'secret'), call.draftSave('1', 'a')]).toEqual([false, true]);
		expect([call.noteSave('1', ' a '), call.noteSave('1', '  '), call.noteSave('1', null)]).toEqual(['a', null, null]);
		expect([call.soundboardPlay('1', { soundId: '1' }), call.streamWatch(undefined, '1'), call.spoiler(undefined)]).toEqual([false, false, false]);
		expect([call.messageHighlight({ content: 'refract' }, false), call.messageHighlight({}, true), call.messageHighlight({}, false)]).toEqual([true, true, false]);
		expect([call.attachments({}, [{ id: '1' }, { id: '2' }]), call.attachments({}, undefined)]).toEqual([[{ id: '2' }], []]);
		const kept = { emoji: { name: '👍' }, count: 2 };
		expect(call.reactions({}, [kept, { emoji: { id: '1', name: 'x' }, count: 5 }])).toEqual([kept]);
		expect([call.channelName({ name: 'general' }), call.channelName({ name: null })]).toEqual(['GENERAL', '']);
		expect(call.channels([{ name: 'general' }, { name: 'off-topic' }])).toEqual([{ name: 'general' }]);
		expect([call.userStatus('1', 'online'), call.userStatus('2', 'offline')]).toEqual(['dnd', 'offline']);
	});

	it('patches Fluxer once per hook, however many plugins use it', async () => {
		const { manager } = await started({ one: { typing: () => false }, two: { typing: () => true } });
		expect(manager.bootPatches()).toEqual([{ ...HOOK_PATCHES.typing, pluginId: HOOKS_ID }]);
	});

	it('chains text changes and keeps the rest of the message', async () => {
		const { call } = await started({
			one: { messageSend: ({ content }) => `${content}1` },
			two: { messageSend: ({ content }) => `${content}2` },
		});
		expect(call.messageSend('1', { content: 'a', nonce: 'n' })).toEqual({ content: 'a12', nonce: 'n' });
	});

	it('skips a plugin that throws, answers nonsense or is turned off', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { manager, call } = await started({
			throws: {
				typing: () => {
					throw new Error('oops');
				},
			},
			nonsense: { typing: (() => 'no') as unknown as () => boolean },
			quiet: { typing: () => false },
		});
		expect(call.typing('1')).toBe(false);
		await manager.setEnabled('quiet', false);
		expect(call.typing('1')).toBe(true);
	});

	it('turns off only the plugins that need a hook Fluxer broke', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { manager } = await started({ typist: { typing: () => false }, other: { reply: () => false } });
		manager.recordReports([{ pluginId: HOOKS_ID, find: String(hookPatches('typing')[0]?.find), status: 'no-effect' }]);
		expect(manager.get('typist')).toMatchObject({ broken: true, running: false });
		expect(manager.get('other')).toMatchObject({ broken: false, running: true });
	});
});
