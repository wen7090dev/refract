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
const { HOOK_NAMES, HOOK_PATCHES, HOOKS_ID } = await import('../src/plugins/hooks.ts');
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
	});

	it('identifies each hook by a different piece of Fluxer', () => {
		expect(new Set(Object.values(HOOK_PATCHES).map((patch) => String(patch.find))).size).toBe(HOOK_NAMES.length);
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
		manager.recordReports([{ pluginId: HOOKS_ID, find: String(HOOK_PATCHES.typing.find), status: 'no-effect' }]);
		expect(manager.get('typist')).toMatchObject({ broken: true, running: false });
		expect(manager.get('other')).toMatchObject({ broken: false, running: true });
	});
});
