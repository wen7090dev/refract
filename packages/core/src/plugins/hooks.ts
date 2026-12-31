import type { PatchDefinition } from '../patching/types.ts';
import type { PluginContext, SettingsSchema } from './types.ts';

export interface HookAction {
	label: string;
	run(): void | Promise<void>;
	/** The `d` attribute of an SVG path drawn on a 24x24 grid. */
	icon?: string;
	disabled?: boolean;
}

export interface HookMenuItem extends HookAction {
	/** Shown in red. */
	danger?: boolean;
}

export type HookButton = HookAction & { icon: string };

/** Fluxer's own objects, as they are in the app: read them, do not modify them. */
export type FluxerObject = Readonly<Record<string, unknown>>;

export interface HookContextMenu {
	/** What was right-clicked. A user can also come with the message or the channel they were clicked in. */
	kind: 'message' | 'user' | 'channel' | 'thread' | 'guild';
	message?: FluxerObject;
	user?: FluxerObject;
	channel?: FluxerObject;
	thread?: FluxerObject;
	guild?: FluxerObject;
}

/**
 * Points in Fluxer that Refract exposes to plugins. The code that ties them to Fluxer lives here and
 * nowhere else: when Fluxer changes, fixing a hook in Refract fixes every plugin that uses it.
 */
export interface FluxerHooks<S extends SettingsSchema = SettingsSchema> {
	/** Fluxer received something from its server (MESSAGE_CREATE, PRESENCE_UPDATE...) and has handled it. */
	event?(event: { type: string; data: unknown }, context: PluginContext<S>): void;
	/** A channel was opened. `guildId` is null in direct messages. */
	channelSelect?(event: { guildId: string | null; channelId: string }, context: PluginContext<S>): void;

	/** You are typing. Return false so that other people are not told. */
	typing?(event: { channelId: string }, context: PluginContext<S>): boolean | void;
	/** Reply was clicked. Return whether the reply mentions its author; `mention` is what would happen otherwise. */
	reply?(event: { shiftKey: boolean; mention: boolean }, context: PluginContext<S>): boolean | void;
	/** A message is about to be sent. Return its new text to change it. */
	messageSend?(event: { channelId: string; content: string }, context: PluginContext<S>): string | void;
	/** An edit is about to be saved. Return its new text to change it. */
	messageEdit?(event: { channelId: string; messageId: string; content: string }, context: PluginContext<S>): string | void;
	/** You are deleting a message. Return false to keep it. */
	messageDelete?(event: { channelId: string; messageId: string }, context: PluginContext<S>): boolean | void;
	/** You are adding or removing a reaction. Return false to cancel. `emoji.id` is null for standard emoji. */
	reaction?(
		event: { channelId: string; messageId: string; emoji: { id: string | null; name: string }; added: boolean },
		context: PluginContext<S>,
	): boolean | void;
	/** Files are being attached. Return the files to attach instead; an empty list attaches none. */
	fileUpload?(event: { channelId: string; files: readonly File[] }, context: PluginContext<S>): readonly File[] | void;
	/** You are joining a voice channel or a call. Return false to stay out. */
	voiceJoin?(event: { guildId: string | null; channelId: string }, context: PluginContext<S>): boolean | void;

	/** A message is being drawn. Return the text to show; the message itself does not change. Runs often: keep it fast. */
	messageRender?(event: { channelId: string; messageId: string; authorId: string | null; content: string }, context: PluginContext<S>): string | void;
	/** A notification is about to be shown. Return false to hide it, or its new texts. */
	notification?(
		event: { title: string; body: string; url: string | null },
		context: PluginContext<S>,
	): boolean | { title?: string; body?: string } | void;
	/** A sound is about to be played. Return false to mute it. */
	sound?(event: { type: string }, context: PluginContext<S>): boolean | void;
	/** Fluxer is opening an external link. Return another address, or false to open nothing. */
	linkOpen?(event: { url: string }, context: PluginContext<S>): string | boolean | void;
	/** Fluxer is copying text (message, link, ID...). Return the text to copy instead. */
	copyText?(event: { text: string }, context: PluginContext<S>): string | void;

	/** A right-click menu is open. Return items to add at its end. */
	contextMenu?(event: HookContextMenu, context: PluginContext<S>): readonly HookMenuItem[] | void;
	/** The bar over a message is shown. Return buttons to add to it. */
	messageButtons?(event: { message: FluxerObject }, context: PluginContext<S>): readonly HookButton[] | void;
	/** The message box is shown. Return buttons to add next to the emoji one. */
	composerButtons?(event: { channelId: string }, context: PluginContext<S>): readonly HookButton[] | void;
}

export type HookName = keyof FluxerHooks;

/** The plugin id that patched code uses to reach the dispatcher. */
export const HOOKS_ID = 'fluxer-hooks';

const FEATURES = 'fluxer_app/src/features';
const MESSAGE_COMMANDS = `${FEATURES}/messaging/commands/MessageCommands.tsx`;

export const HOOK_PATCHES: Readonly<Record<HookName, PatchDefinition>> = {
	event: {
		find: /handleGatewayDispatch\(\i,\i,\i,\i\)\{/,
		module: `${FEATURES}/gateway/transport/ForegroundGatewayDispatchProcessor.ts`,
		replacement: {
			match: /(handleGatewayDispatch\(\i,(\i),\i,\i\)\{this\.dispatchProcessor\.dispatch\([^)]*\))\}/,
			replace: '$1;$self.event($2)}',
		},
	},
	channelSelect: {
		find: 'Route change: guild=',
		module: `${FEATURES}/navigation/state/NavigationSideEffects.ts`,
		replacement: { match: /(\i)&&\((?=\i\.debug\(`Route change: guild=\$\{(\i)\})/, replace: '$1&&($self.channelSelect($2,$1),' },
	},
	typing: {
		find: 'Failed to send typing indicator to channel',
		module: `${FEATURES}/typing/rolling/RollingTypingSender.ts`,
		replacement: { match: /async postTyping\((\i)\)\{/, replace: '$&if(!$self.typing($1))return;' },
	},
	reply: {
		find: 'handleReply:',
		module: `${FEATURES}/channel/components/MessageActionUtils.tsx`,
		replacement: {
			match: /(handleReply:(\i)=>\{\i\(\i,\{suppressMention:)!!\2\?\.shiftKey/,
			replace: '$1!$self.reply(!!$2?.shiftKey)',
		},
	},
	messageSend: {
		find: 'consumeLocalSendReservation',
		module: MESSAGE_COMMANDS,
		replacement: {
			match: /(async function \i\((\i),(\i)\)\{)(let \i=\i\.default\.currentAccountKey;if\(!\i\.\i\.consumeLocalSendReservation)/,
			replace: '$1$3=$self.messageSend($2,$3);$4',
		},
	},
	messageEdit: {
		find: 'Editing message ${',
		module: MESSAGE_COMMANDS,
		replacement: {
			match: /(async function \i\((\i),(\i),(\i)(?:,\i)*\)\{)(?=\i\.debug\(`Editing message )/,
			replace: '$1$4=$self.messageEdit($2,$3,$4);',
		},
	},
	messageDelete: {
		find: 'Using in-flight delete request for message ${',
		module: MESSAGE_COMMANDS,
		replacement: {
			match: /async function \i\((\i),(\i)\)\{(?=[^{}]*\i\.debug\(`Using in-flight delete request)/,
			replace: '$&if(!$self.messageDelete($1,$2))return;',
		},
	},
	reaction: {
		find: 'Adding reaction ${',
		module: `${FEATURES}/messaging/commands/ReactionCommands.tsx`,
		replacement: [
			{
				match: /function \i\(\i,(\i),(\i),(\i)\)\{(?=[^{}]*`Adding reaction \$\{)/,
				replace: '$&if(!$self.reaction($1,$2,$3,!0))return;',
			},
			{
				match: /function \i\(\i,(\i),(\i),(\i),\i\)\{(?=[^{}]*`Removing reaction \$\{)/,
				replace: '$&if(!$self.reaction($1,$2,$3,!1))return;',
			},
		],
	},
	fileUpload: {
		find: /async addFiles\(\i,\i\)\{/,
		module: `${FEATURES}/messaging/upload/CloudUpload.ts`,
		replacement: { match: /async addFiles\((\i),(\i)\)\{/, replace: '$&$2=$self.fileUpload($1,$2);' },
	},
	voiceJoin: {
		find: /\bjoinVoiceChannel\(\i,\i,\i=\{\}\)\{/,
		module: `${FEATURES}/voice/engine/VoiceRuntime.ts`,
		replacement: {
			match: /\bjoinVoiceChannel\((\i),(\i),\i=\{\}\)\{/,
			replace: '$&if(!$self.voiceJoin($1,$2))return Promise.resolve();',
		},
	},
	messageRender: {
		find: 'channel.user-message.jump-heading',
		module: `${FEATURES}/channel/components/UserMessage.tsx`,
		replacement: {
			match: /(\{nodes:\i\}=\(0,\i\.useMemo\)\(\(\)=>\(0,\i\.\i\)\(\{content:)(\i)\.content(,context:[\w$.]+\}\),\[)\2\.content/,
			replace: '$1$self.messageRender($2)$3$self.messageRender($2)',
		},
	},
	notification: {
		find: 'Failed to flash the desktop window for a notification',
		module: `${FEATURES}/notification/utils/NotificationUtils.ts`,
		replacement: {
			match: /async function \i\(\{(?=[^)]*?\btitle:(\i))(?=[^)]*?\bbody:(\i))(?=[^)]*?\burl:(\i))[^)]*\}\)\{try\{if\(\i\.default\.shouldDisableNotifications\)return(\{[^}]*\});/,
			replace: '$&const refract=$self.notification($1,$2,$3);if(!refract)return$4;[$1,$2]=refract;',
		},
	},
	sound: {
		find: /\bplaySound\(\i,\i=!1/,
		module: `${FEATURES}/ui/state/Sound.ts`,
		replacement: { match: /\bplaySound\((\i),\i=!1[^)]*\)\{/, replace: '$&if(!$self.sound($1))return;' },
	},
	linkOpen: {
		find: 'messaging.external-link-utils.open-external-url-with-warning',
		module: `${FEATURES}/messaging/utils/ExternalLinkUtils.tsx`,
		replacement: {
			match: /(function \i\((\i)\)\{)(?=let (\i)=\(0,\i\.\i\)\(\2\);\i\(\3\)\?)/,
			replace: '$1$2=$self.linkOpen($2);if($2===null)return;',
		},
	},
	copyText: {
		find: 'Using Electron clipboard',
		module: `${FEATURES}/ui/commands/TextCopyCommands.ts`,
		replacement: {
			match: /(async function \i\((\i)\)\{)(?=let (\i)=\(0,\i\.\i\)\(\);if\(\3\?\.clipboardWriteText\))/,
			replace: '$1$2=$self.copyText($2);',
		},
	},
	contextMenu: {
		find: 'ui.action-menu.context-menu.reactive-menu-content',
		module: `${FEATURES}/ui/action_menu/ContextMenu.tsx`,
		// The lookaheads pick up the menu's own item and group components, declared further down.
		replacement: {
			match: /(\(0,(\i)\.jsx\)\(\i,\{render:\(\)=>)(\i\.render\(\{onClose:\i\}\))(?=,"data-flx":"ui\.action-menu\.context-menu\.reactive-menu-content")(?=[^]*?[^\w$.](\i)=\(0,\i\.\i\)\(\(\{children:\i\}\)=>\{[^]{0,300}?"ui\.action-menu\.context-menu\.menu-group\.group")(?=[^]*?[^\w$.](\i)\.displayName="MenuItem")/,
			replace: '$1$self.contextMenu($3,$2,$4,$5)',
		},
	},
	messageButtons: {
		find: 'channel.message-action-bar.message-action-bar-core.action-bar"',
		module: `${FEATURES}/channel/components/MessageActionBar.tsx`,
		replacement: {
			match: /("data-flx":"channel\.message-action-bar\.message-action-bar-core\.action-bar",children:\[)(?=(\i)\.state===)(?=[^]*?\(0,(\i)\.jsx\)\((\i),\{(?:ref:\i,)?icon:)/,
			replace: '$1$self.messageButtons($2,$3,$4),',
		},
	},
	composerButtons: {
		find: 'channel.textarea.textarea-buttons.button-container-dense',
		module: `${FEATURES}/channel/components/textarea/TextareaButtons.tsx`,
		replacement: {
			match: /(?<=[{,]channelId:(\i),[^]{0,4000}?)("data-flx":"channel\.textarea\.textarea-buttons\.button-container-dense",children:\[)(?=[^]*?\(0,(\i)\.jsx\)\((\i(?:\.\i)?),\{icon:)/,
			replace: '$2$self.composerButtons($1,$3,$4),',
		},
	},
};

export const HOOK_NAMES = Object.keys(HOOK_PATCHES) as HookName[];

export type HookRunner = <T>(name: HookName, event: () => object, accept: (result: unknown) => result is T, apply: (result: T) => void) => void;

/** The part of React's JSX runtime that patched code hands over. */
interface JsxRuntime {
	jsx(type: unknown, props: object, key?: string): unknown;
	jsxs(type: unknown, props: object, key?: string): unknown;
	Fragment: unknown;
}

// Carries a new login token, which no plugin needs.
const PRIVATE_EVENTS = new Set(['AUTH_SESSION_CHANGE']);
const MENU_TARGETS = ['user', 'message', 'thread', 'channel', 'guild'] as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isString = (value: unknown): value is string => typeof value === 'string';
const isAddress = (value: unknown): value is string | boolean => isBoolean(value) || isString(value);
const isNotificationChange = (value: unknown): value is boolean | Record<string, unknown> => isBoolean(value) || isObject(value);
const isFileList = (value: unknown): value is readonly File[] => Array.isArray(value) && value.every((file) => file instanceof File);
const isIgnored = (_value: unknown): _value is never => false;
const isAction = (value: unknown): value is HookMenuItem => isObject(value) && isString(value.label) && typeof value.run === 'function';
const isActionList = (value: unknown): value is readonly HookMenuItem[] => Array.isArray(value) && value.every(isAction);
const isButtonList = (value: unknown): value is readonly HookButton[] => isActionList(value) && value.every((button) => isString(button.icon));

const ignore = (): void => {};

async function runAction(action: HookAction): Promise<void> {
	try {
		await action.run();
	} catch (error) {
		console.error(`[Refract] "${action.label}" failed`, error);
	}
}

const icons = new Map<string, (props: { className?: string }) => unknown>();

// Cached: React draws an icon again from scratch when its component is a new function.
function iconComponent(path: string, { jsx }: JsxRuntime): (props: { className?: string }) => unknown {
	let icon = icons.get(path);
	if (!icon) {
		icon = ({ className }) =>
			jsx('svg', { className, viewBox: '0 0 24 24', width: 20, height: 20, fill: 'currentColor', 'aria-hidden': true, children: jsx('path', { d: path }) });
		icons.set(path, icon);
	}
	return icon;
}

/** What patched code calls. With no plugin listening, every method behaves like the original Fluxer. */
export function createHookDispatcher(run: HookRunner) {
	const allowed = (name: HookName, event: () => object): boolean => {
		let allow = true;
		run(name, event, isBoolean, (result) => {
			allow &&= result;
		});
		return allow;
	};
	const rewritten = (name: HookName, original: string, event: (text: string) => object): string => {
		let text = original;
		run(name, () => event(text), isString, (result) => {
			text = result;
		});
		return text;
	};

	return {
		event(dispatch: { type: string; data: unknown }): void {
			const { type, data } = dispatch;
			if (!PRIVATE_EVENTS.has(type)) run('event', () => ({ type, data }), isIgnored, ignore);
		},
		channelSelect(guildId: string | null | undefined, channelId: string): void {
			run('channelSelect', () => ({ guildId: !guildId || guildId === '@me' ? null : guildId, channelId }), isIgnored, ignore);
		},
		typing(channelId: string): boolean {
			return allowed('typing', () => ({ channelId }));
		},
		reply(shiftKey: boolean): boolean {
			let mention = !shiftKey;
			run('reply', () => ({ shiftKey, mention }), isBoolean, (result) => {
				mention = result;
			});
			return mention;
		},
		messageSend<T>(channelId: string, message: T): T {
			const original = (message as { content?: unknown } | null)?.content;
			if (!isString(original)) return message;
			const content = rewritten('messageSend', original, (text) => ({ channelId, content: text }));
			return content === original ? message : { ...message, content };
		},
		messageEdit(channelId: string, messageId: string, text: unknown): unknown {
			return isString(text) ? rewritten('messageEdit', text, (content) => ({ channelId, messageId, content })) : text;
		},
		messageDelete(channelId: string, messageId: string): boolean {
			return allowed('messageDelete', () => ({ channelId, messageId }));
		},
		reaction(channelId: string, messageId: string, emoji: { id?: string | null; name: string }, added: boolean): boolean {
			return allowed('reaction', () => ({ channelId, messageId, emoji: { id: emoji.id ?? null, name: emoji.name }, added }));
		},
		fileUpload(channelId: string, original: ArrayLike<File>): ArrayLike<File> {
			let files = original;
			run('fileUpload', () => ({ channelId, files: Array.from(files) }), isFileList, (result) => {
				files = result;
			});
			return files;
		},
		voiceJoin(guildId: string | null | undefined, channelId: string): boolean {
			return allowed('voiceJoin', () => ({ guildId: guildId ?? null, channelId }));
		},
		messageRender(message: { id: string; channelId: string; content: unknown; author?: { id?: string } | null }): unknown {
			const { id: messageId, channelId, content } = message;
			if (!isString(content)) return content;
			const authorId = message.author?.id ?? null;
			return rewritten('messageRender', content, (text) => ({ channelId, messageId, authorId, content: text }));
		},
		/** The texts to show, or null to show nothing. */
		notification(title: string, body: string, url: string | null | undefined): [title: string, body: string] | null {
			let shown = true;
			run('notification', () => ({ title, body, url: url ?? null }), isNotificationChange, (result) => {
				if (isBoolean(result)) {
					shown &&= result;
					return;
				}
				if (isString(result.title)) title = result.title;
				if (isString(result.body)) body = result.body;
			});
			return shown ? [title, body] : null;
		},
		sound(type: string): boolean {
			return allowed('sound', () => ({ type }));
		},
		/** The address to open, or null to open nothing. Fluxer still checks it and warns about unknown sites. */
		linkOpen(original: string): string | null {
			let url = original;
			let open = true;
			run('linkOpen', () => ({ url }), isAddress, (result) => {
				if (isBoolean(result)) open &&= result;
				else url = result;
			});
			return open ? url : null;
		},
		copyText(text: unknown): unknown {
			return isString(text) ? rewritten('copyText', text, (current) => ({ text: current })) : text;
		},
		contextMenu(menu: unknown, react: JsxRuntime, Group: unknown, Item: unknown): unknown {
			const props = isObject(menu) && isObject(menu.props) ? menu.props : {};
			const kind = MENU_TARGETS.find((name) => isObject(props[name]));
			if (!kind) return menu;

			const targets = Object.fromEntries(MENU_TARGETS.filter((name) => isObject(props[name])).map((name) => [name, props[name]]));
			const items: HookMenuItem[] = [];
			run('contextMenu', () => ({ kind, ...targets }), isActionList, (result) => {
				items.push(...result);
			});
			if (items.length === 0) return menu;

			const children = items.map((item, index) =>
				react.jsx(
					Item,
					{
						label: item.label,
						danger: item.danger === true,
						disabled: item.disabled === true,
						icon: isString(item.icon) ? react.jsx(iconComponent(item.icon, react), {}) : undefined,
						onSelect: () => void runAction(item),
						children: item.label,
					},
					`refract-${index}`,
				),
			);
			return react.jsxs(react.Fragment, { children: [menu, react.jsx(Group, { children })] });
		},
		messageButtons(message: FluxerObject, react: JsxRuntime, Button: unknown): unknown {
			const buttons: HookButton[] = [];
			run('messageButtons', () => ({ message }), isButtonList, (result) => {
				buttons.push(...result);
			});
			return buttons.map((button, index) =>
				react.jsx(
					Button,
					{
						label: button.label,
						disabled: button.disabled === true,
						icon: react.jsx(iconComponent(button.icon, react), {}),
						onClick: () => void runAction(button),
					},
					`refract-${index}`,
				),
			);
		},
		composerButtons(channelId: string, react: JsxRuntime, Button: unknown): unknown {
			const buttons: HookButton[] = [];
			run('composerButtons', () => ({ channelId }), isButtonList, (result) => {
				buttons.push(...result);
			});
			return buttons.map((button, index) =>
				react.jsx(
					Button,
					{
						label: button.label,
						disabled: button.disabled === true,
						icon: iconComponent(button.icon, react),
						onClick: () => void runAction(button),
					},
					`refract-${index}`,
				),
			);
		},
	};
}
