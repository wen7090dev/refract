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

export interface HookCommand {
	/** What follows the slash: letters, digits, - and _. */
	name: string;
	description: string;
	/** `args` is the text typed after the name. Return a text to send it as a message. */
	run(event: { channelId: string; args: string }): string | void | Promise<void>;
}

export interface HookRelationship {
	/** `send` is a friend request; `remove` also refuses or withdraws one, and unblocks. */
	action: 'send' | 'accept' | 'remove' | 'block' | 'nickname';
	/** Null when a request is sent by username. */
	userId: string | null;
	username: string | null;
}

export type HookStatus = 'online' | 'idle' | 'dnd' | 'invisible';
export type HookUserStatus = 'online' | 'idle' | 'dnd' | 'offline';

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
	/** You are leaving a voice channel or a call. Return false to stay. */
	voiceLeave?(event: object, context: PluginContext<S>): boolean | void;
	/** You are muting or deafening yourself, or undoing it. Return false to cancel. */
	voiceToggle?(event: { kind: 'mute' | 'deafen'; enabled: boolean }, context: PluginContext<S>): boolean | void;
	/** You are calling someone. Return false to cancel. `silent` calls do not ring. */
	callStart?(event: { channelId: string; silent: boolean }, context: PluginContext<S>): boolean | void;
	/** Someone is calling you. Return false to hide the call and its ringtone. Asked again while it rings. */
	incomingCall?(event: { channelId: string }, context: PluginContext<S>): boolean | void;
	/** You are about to share your screen or a camera device. Return false to cancel. */
	screenShare?(event: object, context: PluginContext<S>): boolean | void;
	/** You are leaving a community. Return false to stay. */
	guildLeave?(event: { guildId: string }, context: PluginContext<S>): boolean | void;
	/** You are adding a message to your bookmarks or removing it. Return false to cancel. */
	messageBookmark?(event: { messageId: string; saved: boolean }, context: PluginContext<S>): boolean | void;
	/** You are voting in a poll. `answerIds` is empty when you take your vote back. Return false to cancel. */
	pollVote?(event: { channelId: string; messageId: string; answerIds: readonly number[] }, context: PluginContext<S>): boolean | void;
	/** You double-clicked a message. Return false so that Fluxer does nothing with it. */
	messageDoubleClick?(event: { message: FluxerObject }, context: PluginContext<S>): boolean | void;
	/** Someone's profile is being opened in full. Return false to cancel. */
	profileOpen?(event: { userId: string; guildId: string | null }, context: PluginContext<S>): boolean | void;
	/** An image or a video is being opened in full. Return false to cancel. */
	mediaOpen?(
		event: { items: readonly FluxerObject[]; index: number; channelId: string | null; messageId: string | null },
		context: PluginContext<S>,
	): boolean | void;
	/** A channel is about to be marked as read. Return false to leave it unread. `manual` tells whether you asked for it. */
	channelRead?(event: { channelId: string; messageId: string | null; manual: boolean }, context: PluginContext<S>): boolean | void;
	/** You are pinning or unpinning a message. Return false to cancel. */
	messagePin?(event: { channelId: string; messageId: string; pinned: boolean }, context: PluginContext<S>): boolean | void;
	/** You are forwarding a message. Return false to cancel. `channelIds` is where it would go. */
	messageForward?(
		event: { channelIds: readonly string[]; channelId: string; messageId: string; comment: string | null },
		context: PluginContext<S>,
	): boolean | void;
	/** What you typed in a channel is being kept for later. Return false to forget it. */
	draftSave?(event: { channelId: string; content: string }, context: PluginContext<S>): boolean | void;
	/** Your private note about someone is about to be saved. Return its new text to change it. */
	noteSave?(event: { userId: string; note: string }, context: PluginContext<S>): string | void;
	/** You are playing a soundboard sound in a call. Return false to cancel. */
	soundboardPlay?(event: { channelId: string; soundId: string }, context: PluginContext<S>): boolean | void;
	/** You are opening someone's stream. Return false to cancel. */
	streamWatch?(event: { channelId: string | null; userId: string }, context: PluginContext<S>): boolean | void;
	/** You are accepting an invite. Return false to cancel. */
	inviteAccept?(event: { code: string }, context: PluginContext<S>): boolean | void;
	/** You are changing your relationship with someone. Return false to cancel. */
	relationship?(event: HookRelationship, context: PluginContext<S>): boolean | void;
	/** Fluxer is working out the status that other people see. Return another one. */
	status?(event: { status: HookStatus }, context: PluginContext<S>): HookStatus | void;

	/** A message is being drawn. Return the text to show; the message itself does not change. Runs often: keep it fast. */
	messageRender?(event: { channelId: string; messageId: string; authorId: string | null; content: string }, context: PluginContext<S>): string | void;
	/** A message is being drawn. Return false to hide it on your side. Runs often: keep it fast. */
	messageVisible?(event: { message: FluxerObject }, context: PluginContext<S>): boolean | void;
	/** A message is being drawn. Return whether it is highlighted like one that mentions you. Runs often: keep it fast. */
	messageHighlight?(event: { message: FluxerObject; highlighted: boolean }, context: PluginContext<S>): boolean | void;
	/** An attached file is being drawn. Return false to hide it. */
	attachmentVisible?(event: { message: FluxerObject; attachment: FluxerObject }, context: PluginContext<S>): boolean | void;
	/** A reaction is being drawn under a message. Return false to hide it. `emoji.id` is null for standard emoji. */
	reactionVisible?(
		event: { message: FluxerObject; emoji: { id: string | null; name: string }; count: number },
		context: PluginContext<S>,
	): boolean | void;
	/** An image, a file or an embed is hidden behind a spoiler. Return false to show it right away. */
	spoiler?(event: { channelId: string | null }, context: PluginContext<S>): boolean | void;
	/** A channel or a category is being drawn in the list of a community. Return the name to show. */
	channelName?(event: { channel: FluxerObject; name: string }, context: PluginContext<S>): string | void;
	/** A channel is being drawn in the list of a community. Return false to hide it on your side. */
	channelVisible?(event: { channel: FluxerObject }, context: PluginContext<S>): boolean | void;
	/** Someone else's status is needed. Return the one to show. Runs very often: keep it fast. */
	userStatus?(event: { userId: string; status: HookUserStatus }, context: PluginContext<S>): HookUserStatus | void;
	/** Someone's name is being shown. Return the name to show. Runs very often: keep it fast. */
	displayName?(
		event: { userId: string; guildId: string | null; channelId: string | null; name: string },
		context: PluginContext<S>,
	): string | void;
	/** The author of a message is being shown. Return a short text to add after their name. */
	nameTag?(event: { message: FluxerObject; name: string }, context: PluginContext<S>): string | void;
	/** A name is being shown in the member list. Return a short text to add after it. */
	memberTag?(event: { userId: string; guildId: string | null; name: string }, context: PluginContext<S>): string | void;
	/** The color of a member's name is needed. Return a CSS color. Runs very often: keep it fast. */
	nameColor?(event: { userId: string; guildId: string }, context: PluginContext<S>): string | void;
	/** The address of someone's avatar is needed. Return another image. Runs very often: keep it fast. */
	avatar?(event: { userId: string; guildId: string | null }, context: PluginContext<S>): string | void;
	/** A date is being written: `time` for the hour alone, `relative` for "Today at...". Return the text to show. */
	timestamp?(event: { date: number; style: 'time' | 'relative' }, context: PluginContext<S>): string | void;
	/** An embed (link preview...) is being drawn. Return false to hide it. */
	embedVisible?(event: { message: FluxerObject; embed: FluxerObject }, context: PluginContext<S>): boolean | void;
	/** Someone is typing. Return false so that it is not shown. */
	userTyping?(event: { channelId: string; userId: string }, context: PluginContext<S>): boolean | void;
	/** Fluxer is showing a short message on screen. Return false to hide it. `text` is null when it is not plain text. */
	toast?(event: { type: string; text: string | null }, context: PluginContext<S>): boolean | void;
	/** The title of the window changes. Return the one to show. */
	windowTitle?(event: { title: string }, context: PluginContext<S>): string | void;
	/** The number on the app's icon changes; -1 is a dot. Return the one to show, 0 for none. */
	badge?(event: { count: number }, context: PluginContext<S>): number | void;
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
	/** The bar at the top of a channel is shown. Return buttons to add to it. */
	headerButtons?(event: { channel: FluxerObject }, context: PluginContext<S>): readonly HookButton[] | void;
	/** Your own area, at the bottom left, is shown. Return buttons to add before the microphone one. */
	userAreaButtons?(event: object, context: PluginContext<S>): readonly HookButton[] | void;
	/** A block of code is shown. Return buttons to add above it. */
	codeButtons?(event: { code: string; language: string | null }, context: PluginContext<S>): readonly HookButton[] | void;
	/** A message is being drawn. Return a text or a new element to show below it. */
	messageFooter?(event: { message: FluxerObject }, context: PluginContext<S>): string | HTMLElement | void;
	/** Someone's profile card is being drawn. Return a text or a new element to show in it. */
	profileContent?(event: { user: FluxerObject }, context: PluginContext<S>): string | HTMLElement | void;
	/** Return the slash commands to add to the message box. */
	commands?(event: object, context: PluginContext<S>): readonly HookCommand[] | void;
}

export type HookName = keyof FluxerHooks;

/** The plugin id that patched code uses to reach the dispatcher. */
export const HOOKS_ID = 'fluxer-hooks';

const FEATURES = 'fluxer_app/src/features';
const MESSAGE_COMMANDS = `${FEATURES}/messaging/commands/MessageCommands.tsx`;

export const HOOK_PATCHES: Readonly<Record<HookName, PatchDefinition | readonly PatchDefinition[]>> = {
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
	voiceLeave: {
		find: /function \i\(\{revealWindow:\i=!1,afterLeave:/,
		module: `${FEATURES}/voice/commands/VoiceLeaveCommands.tsx`,
		replacement: { match: /function \i\(\{revealWindow:\i=!1,afterLeave:[^)]*\}=\{\}\)\{/, replace: '$&if(!$self.voiceLeave())return;' },
	},
	voiceToggle: {
		find: /\btoggleSelfMute\(\{writer:\i="user"\}=/,
		module: `${FEATURES}/voice/state/LocalVoiceState.ts`,
		replacement: [
			{ match: /\btoggleSelfMute\(\{writer:[^)]*\}=\{\}\)\{/, replace: '$&if(!$self.voiceToggle("mute",!this.getSelfMute()))return;' },
			{ match: /\btoggleSelfDeaf\(\{writer:[^)]*\}=\{\}\)\{/, replace: '$&if(!$self.voiceToggle("deafen",!this.getSelfDeaf()))return;' },
		],
	},
	callStart: {
		find: 'Call eligibility prefetch failed',
		module: `${FEATURES}/voice/commands/CallCommands.ts`,
		replacement: { match: /function \i\((\i),\{silent:(\i),inputTimeStamp:\i\}\)\{/, replace: '$&if(!$self.callStart($1,$2))return;' },
	},
	incomingCall: {
		find: 'shouldPlayIncomingRing:!1',
		module: `${FEATURES}/voice/components/IncomingCallManager.tsx`,
		replacement: {
			match: /new Set\((\i)=(\i\.signals\.incomingCallIds)\)([^]{0,400}?shouldPlayIncomingRing:)(?=\(\i=\i\.signals\)\.hasRingingCalls&&)/,
			replace: 'new Set($1=$self.incomingCalls($2))$3$1.length>0&&',
		},
	},
	screenShare: {
		find: 'Failed to start device screen share',
		module: `${FEATURES}/voice/utils/ScreenShareStartFlow.ts`,
		replacement: [
			{
				match: /async function \i\(\i,\i\)\{(?=return\(0,\i\.\i\)\(\)\?\(\(0,\i\.handleMediaPermissionBlocked\)\("screen"\),!1\):)/,
				replace: '$&if(!$self.screenShare())return!1;',
			},
			{
				match: /async function \i\(\i,\i=null\)\{(?=return \i\(async\(\)=>\{[^]{0,400}?\.startDeviceScreenShare\()/,
				replace: '$&if(!$self.screenShare())return!1;',
			},
		],
	},
	guildLeave: {
		find: 'Failed to leave guild ${',
		module: `${FEATURES}/guild/commands/GuildCommands.ts`,
		replacement: {
			match: /async function \i\((\i),\i=\{\}\)\{(?=try\{await \i\.\i\.delete\(\i\.\i\.USER_GUILDS\()/,
			replace: '$&if(!$self.guildLeave($1))return;',
		},
	},
	messageBookmark: {
		find: 'from saved messages`',
		module: `${FEATURES}/messaging/commands/SavedMessageCommands.tsx`,
		replacement: [
			{
				match: /async function \i\(\i,\i,(\i)\)\{(?=let \i=\i\.\i\.setOptimistic\(\1,\i,!0\))/,
				replace: '$&if(!$self.messageBookmark($1,!0))return;',
			},
			{
				match: /async function \i\(\i,(\i)\)\{(?=let \i=\i\.\i\.setOptimistic\(\1,null,!1\))/,
				replace: '$&if(!$self.messageBookmark($1,!1))return;',
			},
		],
	},
	pollVote: {
		find: '"answerless-hidden":"answerless-shown"',
		module: `${FEATURES}/messaging/commands/PollCommands.tsx`,
		replacement: {
			match: /function \i\(\i,(\i),(\i),(\i),\i\)\{(?=let \i=\i\.\i\.currentUserId;if\(!\i\|\|!\i\.\i\.isOpen\(\2,)/,
			replace: '$&if(!$self.pollVote($1,$2,$3))return;',
		},
	},
	messageDoubleClick: {
		find: '"data-flx":"channel.message.article.alt-click"',
		module: `${FEATURES}/channel/components/ChannelMessage.tsx`,
		replacement: {
			match: /(role:"article",[^]{0,400}?"data-message-id":(\i)\.id,[^]{0,3000}?,onDoubleClick:)(\i)(?=,)/,
			replace: '$1$self.messageDoubleClick($2,$3)',
		},
	},
	profileOpen: {
		find: 'Skipping profile open while protected routes',
		module: `${FEATURES}/user/commands/UserProfileCommands.tsx`,
		replacement: {
			match: /function \i\((\i),(\i),(\i)\)\{(?=return \i\(\)\?\(\i\.\i\.enabled\?\i\.\i\.open\(\1,\2,\3\):)/,
			replace: '$&if(!$self.profileOpen($1,$2))return!1;',
		},
	},
	mediaOpen: {
		find: /\bopen\([^)]*\)\{this\.isOpen=!0,this\.items=/,
		module: `${FEATURES}/ui/state/MediaViewer.ts`,
		replacement: {
			match: /\bopen\((\i),(\i),(\i),(\i),[^)]*\)\{(?=this\.isOpen=!0,this\.items=)/,
			replace: '$&if(!$self.mediaOpen($1,$2,$3,$4))return;',
		},
	},
	channelRead: {
		find: /\bapplyAck\(\i,\i\)\{/,
		module: `${FEATURES}/read_state/state/ReadStates.ts`,
		replacement: {
			match: /\bapplyAck\((\i),(\i)\)\{(?=[^]*?return"ignored"===\i\.type\?(\{acked:!1,[^}]*\}))/,
			replace: '$&if(!$self.channelRead($1,$2))return$3;',
		},
	},
	messagePin: {
		find: /\.CHANNEL_PIN\(/,
		module: `${FEATURES}/channel/commands/ChannelPinsCommands.tsx`,
		replacement: {
			match: /async function \i\((\i),(\i),(\i)\)\{(?=let \i=\i\.\i\.CHANNEL_PIN\(\2,\3\);"pin"===\1\?)/,
			replace: '$&if(!$self.messagePin($2,$3,"pin"===$1))return;',
		},
	},
	messageForward: {
		find: 'Forwarding message ${',
		module: MESSAGE_COMMANDS,
		replacement: {
			match: /async function \i\((\i),(\i),(\i)\)\{(?=\i\.debug\(`Forwarding message )/,
			replace: '$&if(!$self.messageForward($1,$2,$3))return!1;',
		},
	},
	draftSave: {
		find: 'Creating draft for channel ${',
		module: `${FEATURES}/messaging/commands/DraftCommands.ts`,
		replacement: {
			match: /function\(\i,(\i),(\i),\i\)\{(?=return \i\(\i\)\?\(\i\.debug\(`Creating draft for channel )/,
			replace: '$&if(!$self.draftSave($1,$2))return!1;',
		},
	},
	noteSave: {
		find: 'Failed to update note for user ${',
		module: `${FEATURES}/user/commands/UserNoteCommands.ts`,
		replacement: { match: /async function\((\i),(\i)\)\{(?=try\{await async function\(\i,\i\)\{await \i\.\i\.put\(\i\.\i\.USER_NOTE\()/, replace: '$&$2=$self.noteSave($1,$2);' },
	},
	soundboardPlay: {
		find: /\.CHANNEL_SEND_SOUNDBOARD_SOUND\(/,
		module: `${FEATURES}/voice/commands/SoundboardCommands.ts`,
		replacement: {
			match: /async function\((\i),(\i)\)\{(?=let \i=Date\.now\(\),\i=\i\.\i\.callBusyMs\(\1,)/,
			replace: '$&if(!$self.soundboardPlay($1,$2))return;',
		},
	},
	streamWatch: {
		find: /\.startWatching\(\i\),\i&&\i\.default\.channelId===/,
		module: `${FEATURES}/voice/commands/VoiceStreamWatchCommands.ts`,
		replacement: {
			match: /let\{streamKey:\i,guildId:\i,channelId:(\i),userId:(\i),connectionId:\i,inputTimeStamp:\i\}=\i;/,
			replace: '$&if(!$self.streamWatch($1,$2))return;',
		},
	},
	inviteAccept: {
		find: 'Accepting invite with code ${',
		module: `${FEATURES}/invite/commands/InviteCommands.tsx`,
		// Fluxer already treats this error as a change of mind, not as a failure.
		replacement: {
			match: /=async\((\i),\i\)=>\{(?=if\(\(0,\i\.\i\)\(\)\)throw (new DOMException\("Invite accept skipped","AbortError"\)))/,
			replace: '$&if(!$self.inviteAccept($1))throw $2;',
		},
	},
	relationship: {
		find: 'case"send-by-tag"',
		module: `${FEATURES}/relationship/commands/RelationshipCommands.ts`,
		replacement: {
			match: /async function \i\((\i)\)\{(?=switch\(\1\.kind\)\{case"send")/,
			replace: '$&if(!$self.relationship($1))return;',
		},
	},
	status: {
		find: /\bapplySettings\(\i,\i\)\{let \i=\i\.status,/,
		module: `${FEATURES}/presence/state/LocalPresence.ts`,
		replacement: {
			match: /(\bapplySettings\(\i,\i\)\{let (\i)=\i\.status,(\i)=[^,]+,\i=this\.syncAfk\(\i,\i\),\i=)(\2===\i\.\i\.ONLINE&&\3>0\?\i\.\i\.IDLE:\2)/,
			replace: '$1$self.status($4)',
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
	messageVisible: {
		find: '"data-flx":"channel.message.focus-ring"',
		module: `${FEATURES}/channel/components/ChannelMessage.tsx`,
		replacement: {
			match: /(role:"article",[^]{0,400}?"data-message-id":(\i)\.id,[^]{0,3000}?,style:)(\i)(?=[,}])/,
			replace: '$1$self.messageVisible($2)?$3:{display:"none"}',
		},
	},
	messageHighlight: {
		find: /\bisMentioned\(\)\{return \i\(this\.toJSON\(\)\)\}/,
		module: `${FEATURES}/messaging/models/MessagingMessage.ts`,
		replacement: { match: /\bisMentioned\(\)\{return (\i\(this\.toJSON\(\)\))\}/, replace: 'isMentioned(){return $self.messageHighlight(this,$1)}' },
	},
	attachmentVisible: {
		find: '"channel.message-attachments.attachment-mosaic"',
		module: `${FEATURES}/channel/components/MessageAttachments.tsx`,
		// The same code draws the files of a message and those of a message it forwards.
		replacement: {
			match: /(shouldUseMosaic:\i\}=\i\()(\i\.attachments)(?=\);return\(0,\i\.jsxs\)\(\i\.Fragment,\{children:\[\i&&\(0,\i\.jsx\)\(\i,\{attachments:\i,message:(\i),)/g,
			replace: '$1$self.attachments($3,$2)',
		},
	},
	reactionVisible: {
		find: '"channel.message-reactions.reactions-grid"',
		module: `${FEATURES}/channel/components/MessageReactions.tsx`,
		replacement: {
			match: /(\i)\.map\((?=\i=>\(0,\i\.jsx\)\(\i,\{message:(\i),reaction:)/,
			replace: '$self.reactions($2,$1).map(',
		},
	},
	spoiler: {
		find: /\{hidden:\i&&!\i&&!\i&&!\i,reveal:/,
		module: `${FEATURES}/messaging/utils/SpoilerUtils.ts`,
		replacement: { match: /(\{hidden:)(\i)(?=&&!\i&&!\i&&!\i,reveal:)(?<=function \i\(\2,(\i),\i=\[\]\)\{[^]{0,600}?)/, replace: '$1$2&&$self.spoiler($3)' },
	},
	channelName: {
		find: '"app.channel-item.channel-item-content"',
		module: `${FEATURES}/app/components/layout/ChannelItem.tsx`,
		replacement: {
			match: /name:(\i)\.name\?\?""(?=,actions:\i,[^{}]*"data-flx":"app\.channel-item\.channel-item-content"\})/,
			replace: 'name:$self.channelName($1)',
		},
	},
	channelVisible: {
		find: '"app.channel-list-content.channel-group"',
		module: `${FEATURES}/app/components/layout/ChannelListContent.tsx`,
		replacement: { match: /(\i\.visible(?:Text|Voice)Channels)\.map\(/g, replace: '$self.channels($1).map(' },
	},
	userStatus: {
		find: /\bgetStatus\(\i\)\{return this\.statuses\.get\(\i\)\?\?/,
		module: `${FEATURES}/presence/state/Presence.ts`,
		replacement: {
			match: /\bgetStatus\((\i)\)\{return (this\.statuses\.get\(\1\)\?\?[\w$.]+)\}/,
			replace: 'getStatus($1){return $self.userStatus($1,$2)}',
		},
	},
	displayName: {
		find: /\.nick\.length>0\?\i\.nick:\i\.user\.displayName\|\|/,
		module: `${FEATURES}/user/utils/NicknameUtils.ts`,
		replacement: [
			{
				match: /(function \i\((\i),(\i),(\i)\)\{let \i,\i,(\i)=\2\.displayName\|\|\2\.globalName\|\|\2\.username\|\|\2\.id\|\|""[^]{0,900}?return )\5\}/,
				replace: '$1$self.displayName($5,$2.id,$3,$4)}',
			},
			{
				match: /(function \i\((\i)\)\{let (\i)=\i\(\2\.user\.id\);return )(null!==\3\?\3:[^}]*?\|\|\2\.user\.id\|\|"")\}/,
				replace: '$1$self.displayName($4,$2.user.id,$2.guildId)}',
			},
		],
	},
	nameTag: {
		find: 'channel.message-username.context-menu-underline.key-down',
		module: `${FEATURES}/channel/components/MessageUsername.tsx`,
		replacement: {
			match: /(?<=\(\(\{user:\i,message:(\i),[^]{0,2500}?)\(0,(\i)\.jsx\)\("span",\{([^]{0,300}?"data-flx":"channel\.message-username\.context-menu-underline\.key-down",children:)(\i)\}/,
			replace: '(0,$2.jsx)("span",{$3$self.nameTag($1,$4,$2)}',
		},
	},
	memberTag: {
		find: '"channel.member-list-item.name"',
		module: `${FEATURES}/channel/components/MemberListItem.tsx`,
		replacement: {
			match: /(?<=\{user:(\i),channelId:\i,guildId:(\i),[^]*?)\(0,(\i)\.jsx\)\("span",\{([^]{0,200}?"data-flx":"channel\.member-list-item\.name",children:)(\i)\}/,
			replace: '(0,$3.jsx)("span",{$4$self.memberTag($1,$2,$5,$3)}',
		},
	},
	nameColor: {
		find: /\bgetColorString\(\)\{/,
		module: `${FEATURES}/member/models/GuildMember.ts`,
		replacement: { match: /\bgetColorString\(\)\{/, replace: '$&const refract=$self.nameColor(this);if(refract)return refract;' },
	},
	avatar: {
		find: /\{guildId:\i,userId:\i,avatar:\i,memberAvatar:/,
		module: `${FEATURES}/user/utils/AvatarUtils.ts`,
		replacement: [
			{
				match: /function \i\(\{id:(\i),avatar:\i\},\i=!1,\i=160\)\{/,
				replace: '$&const refract=$self.avatar($1);if(refract)return refract;',
			},
			{
				match: /function \i\(\{guildId:(\i),userId:(\i),avatar:\i,memberAvatar:[^)]*\)\{/,
				replace: '$&const refract=$self.avatar($2,$1);if(refract)return refract;',
			},
		],
	},
	timestamp: {
		find: '.startsWith("Yesterday at ")',
		module: `${FEATURES}/user/utils/DateFormatting.ts`,
		replacement: [
			{
				match: /:function\((\i),\i\)\{(?=let [^{}]{0,300}?\.startsWith\("Today at "\))/,
				replace: '$&const refract=$self.timestamp($1,"relative");if(refract)return refract;',
			},
			{
				match: /:function\((\i)\)\{(?=let (\i)=\(0,\i\.\i\)\(\);return \i\(\1,\2,\i\(\2\)\)\})/,
				replace: '$&const refract=$self.timestamp($1,"time");if(refract)return refract;',
			},
		],
	},
	embedVisible: {
		find: '"channel.message-attachments.embed"',
		module: `${FEATURES}/channel/components/MessageAttachments.tsx`,
		replacement: {
			match: /(\i)\.embeds\.map\(\((\i),(\i)\)=>\{(?=let \i=`\$\{\2\.id\}-\$\{\3\}`;return\(0,\i\.jsx\)\(\i,\{embed:\2,message:\1)/,
			replace: '$&if(!$self.embedVisible($1,$2))return null;',
		},
	},
	userTyping: {
		find: /\bstart\(\i,\i,\i\)\{let \i=\i\(\i,\i\),\i=this\.timers/,
		module: `${FEATURES}/typing/rolling/RollingTypingStore.ts`,
		replacement: {
			match: /\bstart\((\i),(\i),\i\)\{(?=let \i=\i\(\1,\2\),\i=this\.timers)/,
			replace: '$&if(!$self.userTyping($1,$2))return;',
		},
	},
	toast: {
		find: 'Creating toast: ${',
		module: `${FEATURES}/ui/state/Toast.ts`,
		replacement: { match: /\bcreateToast\((\i)\)\{(?=let \i=[^;]*;return \i\.debug\(`Creating toast: )/, replace: '$&if(!$self.toast($1))return"";' },
	},
	windowTitle: {
		find: /document\.title=\(\i=\(\i=\i\)\.length\?/,
		module: `${FEATURES}/window/state/DocumentTitle.ts`,
		replacement: { match: /document\.title=(\(\i=\(\i=\i\)\.length\?[^;]*?:\i\))(?=\};)/, replace: 'document.title=$self.windowTitle($1)' },
	},
	badge: {
		find: 'Failed to set Electron badge',
		module: `${FEATURES}/app/components/AppNotificationBadge.ts`,
		replacement: {
			match: /=\((\i),\i\)=>\{(?=let \i=\(0,\i\.\i\)\(\);try\{\i\?\.setUnreadBadge)/,
			replace: '$&$1=$self.badge($1);',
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
	headerButtons: {
		find: 'channel.channel-header.header-right-section',
		module: `${FEATURES}/channel/components/ChannelHeader.tsx`,
		replacement: {
			match: /("data-flx":"channel\.channel-header\.header-right-section",children:\[)(?=[^]*?"data-flx":"channel\.channel-header\.overflow-slot\.pins",children:\(0,(\i)\.jsx\)\(\i(?:\.\i)?,\{channel:(\i),)(?=[^]*?\(0,\i\.jsx\)\((\i(?:\.\i)?),\{icon:[^{}]*?"data-flx":"channel\.channel-header\.channel-header-icon\.)/,
			replace: '$1$self.headerButtons($3,$2,$4),',
		},
	},
	userAreaButtons: {
		find: 'app.user-area.user-area-inner.controls-container',
		module: `${FEATURES}/app/components/layout/UserArea.tsx`,
		replacement: {
			match: /("data-flx":"app\.user-area\.user-area-inner\.controls-container",children:\[)(?=\(0,(\i)\.jsx\))(?=[^]*?className:\(0,\i\.\$\)\((\i\.\i),[^]*?className:(\i\.\i),"data-flx":"app\.user-area\.user-area-inner\.control-icon")/,
			replace: '$1$self.userAreaButtons($2,$3,$4),',
		},
	},
	codeButtons: {
		find: 'code-elements.rich-code-block-renderer.copy-button"',
		module: `${FEATURES}/messaging/components/markdown/renderers/common/CodeElements.tsx`,
		// Fluxer draws a block in several ways depending on its language: the copy button is what they all have.
		replacement: {
			match: /(?<=\{content:(\i),language:(\i)\}=[^]{0,2500}?)\(0,(\i)\.jsx\)\(\i\.\i,\{value:\1,[^{}]*"data-flx":"[\w.-]*code-elements\.rich-code-block-renderer\.copy-button"\}\)/,
			replace: '(0,$3.jsxs)($3.Fragment,{children:[$&,$self.codeButtons($1,$2,$3)]})',
		},
	},
	messageFooter: {
		find: 'channel.message-attachments.message-thread-chip',
		module: `${FEATURES}/channel/components/MessageAttachments.tsx`,
		replacement: {
			match: /\(0,(\i)\.jsx\)\(\i\.\i,\{message:(\i),"data-flx":"channel\.message-attachments\.message-thread-chip"\}\)(?=\]\}\))/,
			replace: '$&,$self.messageFooter($2,$1)',
		},
	},
	profileContent: {
		find: 'user.user-profile-popout.user-profile-membership-info',
		module: `${FEATURES}/user/components/popouts/UserProfilePopout.tsx`,
		replacement: {
			match: /\i&&\(0,(\i)\.jsx\)\(\i\.\i,\{profile:\i,user:(\i),"data-flx":"user\.user-profile-popout\.user-profile-membership-info"\}\)/,
			replace: '$&,$self.profileContent($2,$1)',
		},
	},
	commands: [
		{
			find: 'name:"/shrug"',
			module: `${FEATURES}/devtools/hooks/useCommands.ts`,
			replacement: {
				match: /return (\i\?(\i)\.filter\(\i=>"\/msg"!==\i\.name\):\2)(?=\},\[)/,
				replace: 'return $self.commandList($1)',
			},
		},
		{
			find: 'Failed to execute command',
			module: `${FEATURES}/messaging/hooks/useMessageSubmission.tsx`,
			// Goes right before Fluxer looks for its own commands, and empties the message box the way it does.
			replacement: {
				match: /(let (\i)=\i\.trim\(\),(\i)=(\i)\(\2\),(\i)=null;null===(\i)\?\5=[^]{0,900}?if\(null!==\i&&null!==\i\)\{\i\.\i\([^)]*\),)(\i\(""\),\i\(\),\i\.\i\(\i,\i\),\i\.stopTyping\((\i)\))(,[^;{}]*;return\})(?=if\(\i\(\i,null!==(\i),)/,
				replace:
					'$1$7$9if(null===$10){const refract=$self.command($8,$2);if(null===refract){$7;return}if(void 0!==refract){$2=refract;$3=$4($2);$5=$6=null}}',
			},
		},
	],
};

export const HOOK_NAMES = Object.keys(HOOK_PATCHES) as HookName[];

export function hookPatches(name: HookName): readonly PatchDefinition[] {
	return [HOOK_PATCHES[name]].flat();
}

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

const STATUSES: ReadonlySet<unknown> = new Set<HookStatus>(['online', 'idle', 'dnd', 'invisible']);
const isStatus = (value: unknown): value is HookStatus => STATUSES.has(value);
const USER_STATUSES: ReadonlySet<unknown> = new Set<HookUserStatus>(['online', 'idle', 'dnd', 'offline']);
const isUserStatus = (value: unknown): value is HookUserStatus => USER_STATUSES.has(value);
const isCommand = (value: unknown): value is HookCommand =>
	isObject(value) && isString(value.name) && /^[\w-]{1,32}$/.test(value.name) && isString(value.description) && typeof value.run === 'function';
const isCommandList = (value: unknown): value is readonly HookCommand[] => Array.isArray(value) && value.every(isCommand);

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isContent = (value: unknown): value is string | HTMLElement =>
	isString(value) || (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement);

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

	const buttonsOf = (name: HookName, event: () => object): HookButton[] => {
		const buttons: HookButton[] = [];
		run(name, event, isButtonList, (result) => {
			buttons.push(...result);
		});
		return buttons;
	};
	const tagged = (hook: HookName, event: () => object, text: string, react: JsxRuntime): unknown => {
		const tags: string[] = [];
		run(hook, event, isString, (tag) => {
			if (tag) tags.push(tag);
		});
		if (tags.length === 0) return text;
		const style = { marginLeft: 4, fontSize: '.8em', fontWeight: 500, color: 'var(--text-tertiary, #949ba4)' };
		return react.jsxs(react.Fragment, { children: [text, react.jsx('span', { className: 'refract-name-tag', style, children: tags.join(' ') })] });
	};
	const answer = (name: HookName, event: () => object): string | null => {
		let text: string | null = null;
		run(name, event, isString, (result) => {
			text = result || text;
		});
		return text;
	};
	const contentOf = (name: HookName, event: () => object, react: JsxRuntime): unknown => {
		const content: Array<string | HTMLElement> = [];
		run(name, event, isContent, (result) => {
			if (result) content.push(result);
		});
		if (content.length === 0) return null;
		const ref = (host: HTMLElement | null): void => host?.replaceChildren(...content);
		return react.jsx('div', { className: `refract-${name}`, ref });
	};
	const pluginCommands = (): HookCommand[] => {
		const commands: HookCommand[] = [];
		run('commands', () => ({}), isCommandList, (result) => {
			commands.push(...result);
		});
		return commands;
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
		voiceLeave(): boolean {
			return allowed('voiceLeave', () => ({}));
		},
		voiceToggle(kind: 'mute' | 'deafen', enabled: boolean): boolean {
			return allowed('voiceToggle', () => ({ kind, enabled }));
		},
		callStart(channelId: string, silent: unknown): boolean {
			return allowed('callStart', () => ({ channelId, silent: silent === true }));
		},
		incomingCalls(channelIds: readonly string[]): readonly string[] {
			return channelIds.filter((channelId) => allowed('incomingCall', () => ({ channelId })));
		},
		screenShare(): boolean {
			return allowed('screenShare', () => ({}));
		},
		guildLeave(guildId: string): boolean {
			return allowed('guildLeave', () => ({ guildId }));
		},
		messageBookmark(messageId: string, saved: boolean): boolean {
			return allowed('messageBookmark', () => ({ messageId, saved }));
		},
		pollVote(channelId: string, messageId: string, answerIds: readonly number[]): boolean {
			return allowed('pollVote', () => ({ channelId, messageId, answerIds: [...answerIds] }));
		},
		messageDoubleClick(message: FluxerObject, original?: (event: unknown) => void): (event: unknown) => void {
			return (event) => {
				if (allowed('messageDoubleClick', () => ({ message }))) original?.(event);
			};
		},
		profileOpen(userId: string, guildId?: string | null): boolean {
			return allowed('profileOpen', () => ({ userId, guildId: guildId ?? null }));
		},
		mediaOpen(items: readonly FluxerObject[], index: number, channelId?: string | null, messageId?: string | null): boolean {
			return allowed('mediaOpen', () => ({ items, index, channelId: channelId ?? null, messageId: messageId ?? null }));
		},
		memberTag(user: { id: string }, guildId: string | null | undefined, name: string, react: JsxRuntime): unknown {
			return tagged('memberTag', () => ({ userId: user.id, guildId: guildId ?? null, name }), name, react);
		},
		nameColor(member: { user: { id: string }; guildId: string }): string | null {
			return answer('nameColor', () => ({ userId: member.user.id, guildId: member.guildId }));
		},
		avatar(userId: string, guildId?: string | null): string | null {
			return answer('avatar', () => ({ userId, guildId: guildId ?? null }));
		},
		timestamp(value: string | number | Date, style: 'time' | 'relative'): string | null {
			return answer('timestamp', () => ({ date: new Date(value).getTime(), style }));
		},
		embedVisible(message: FluxerObject, embed: FluxerObject): boolean {
			return allowed('embedVisible', () => ({ message, embed }));
		},
		userTyping(channelId: string, userId: string): boolean {
			return allowed('userTyping', () => ({ channelId, userId }));
		},
		toast(options: { type?: string; children?: unknown }): boolean {
			const { type = 'info', children } = options;
			return allowed('toast', () => ({ type, text: isString(children) ? children : null }));
		},
		windowTitle(original: string): string {
			return rewritten('windowTitle', original, (title) => ({ title }));
		},
		badge(original: number): number {
			let count = original;
			run('badge', () => ({ count }), isNumber, (result) => {
				count = result;
			});
			return count;
		},
		codeButtons(code: string, language: string | null | undefined, react: JsxRuntime): unknown {
			const buttons = buttonsOf('codeButtons', () => ({ code, language: language || null }));
			if (buttons.length === 0) return null;
			const children = buttons.map((button, index) =>
				react.jsx(
					'button',
					{
						type: 'button',
						style: { border: 0, padding: 4, background: 'none', color: 'inherit', cursor: 'pointer' },
						title: button.label,
						'aria-label': button.label,
						disabled: button.disabled === true,
						onClick: () => void runAction(button),
						children: react.jsx(iconComponent(button.icon, react), {}),
					},
					`refract-${index}`,
				),
			);
			return react.jsx('div', { className: 'refract-code-buttons', style: { display: 'flex', gap: 4, padding: 4 }, children });
		},
		messageFooter(message: FluxerObject, react: JsxRuntime): unknown {
			return contentOf('messageFooter', () => ({ message }), react);
		},
		profileContent(user: FluxerObject, react: JsxRuntime): unknown {
			return contentOf('profileContent', () => ({ user }), react);
		},
		channelRead(state: { channelId: string }, ack: { messageId?: string | null; isExplicitUserAction?: boolean }): boolean {
			const { messageId = null, isExplicitUserAction: manual = false } = ack;
			return allowed('channelRead', () => ({ channelId: state.channelId, messageId, manual }));
		},
		messagePin(channelId: string, messageId: string, pinned: boolean): boolean {
			return allowed('messagePin', () => ({ channelId, messageId, pinned }));
		},
		messageForward(channelIds: readonly string[], source: { channel_id: string; message_id: string }, comment?: string | null): boolean {
			const { channel_id: channelId, message_id: messageId } = source;
			return allowed('messageForward', () => ({ channelIds: [...channelIds], channelId, messageId, comment: comment || null }));
		},
		draftSave(channelId: string, content: string): boolean {
			return allowed('draftSave', () => ({ channelId, content }));
		},
		noteSave(userId: string, original: string | null): string | null {
			return rewritten('noteSave', original ?? '', (note) => ({ userId, note })) || null;
		},
		soundboardPlay(channelId: string, sound: { soundId: string }): boolean {
			return allowed('soundboardPlay', () => ({ channelId, soundId: sound.soundId }));
		},
		streamWatch(channelId: string | null | undefined, userId: string): boolean {
			return allowed('streamWatch', () => ({ channelId: channelId ?? null, userId }));
		},
		messageHighlight(message: FluxerObject, original: boolean): boolean {
			let highlighted = original;
			run('messageHighlight', () => ({ message, highlighted }), isBoolean, (result) => {
				highlighted = result;
			});
			return highlighted;
		},
		attachments(message: FluxerObject, attachments: readonly FluxerObject[] | null | undefined): readonly FluxerObject[] {
			return (attachments ?? []).filter((attachment) => allowed('attachmentVisible', () => ({ message, attachment })));
		},
		reactions<T extends { emoji: { id?: string | null; name: string }; count: number }>(message: FluxerObject, reactions: readonly T[]): readonly T[] {
			return reactions.filter(({ emoji, count }) =>
				allowed('reactionVisible', () => ({ message, emoji: { id: emoji.id ?? null, name: emoji.name }, count })),
			);
		},
		spoiler(channelId: string | null | undefined): boolean {
			return allowed('spoiler', () => ({ channelId: channelId ?? null }));
		},
		channelName(channel: FluxerObject): string {
			return rewritten('channelName', isString(channel.name) ? channel.name : '', (name) => ({ channel, name }));
		},
		channels(channels: readonly FluxerObject[]): readonly FluxerObject[] {
			return channels.filter((channel) => allowed('channelVisible', () => ({ channel })));
		},
		userStatus(userId: string, original: string): string {
			let status = original;
			run('userStatus', () => ({ userId, status }), isUserStatus, (result) => {
				status = result;
			});
			return status;
		},
		inviteAccept(code: string): boolean {
			return allowed('inviteAccept', () => ({ code }));
		},
		relationship(change: { kind: string; userId?: string; username?: string }): boolean {
			const { kind, userId = null, username = null } = change;
			return allowed('relationship', () => ({ action: kind === 'send-by-tag' ? 'send' : kind, userId, username }));
		},
		status(original: string): string {
			let status = original;
			run('status', () => ({ status }), isStatus, (result) => {
				status = result;
			});
			return status;
		},
		messageVisible(message: FluxerObject): boolean {
			return allowed('messageVisible', () => ({ message }));
		},
		displayName(original: string, userId: string, guildId: string | null | undefined, channelId?: string | null): string {
			return rewritten('displayName', original, (name) => ({ userId, guildId: guildId ?? null, channelId: channelId ?? null, name }));
		},
		nameTag(message: FluxerObject, name: string, react: JsxRuntime): unknown {
			return tagged('nameTag', () => ({ message, name }), name, react);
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
			return buttonsOf('messageButtons', () => ({ message })).map((button, index) =>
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
			return buttonsOf('composerButtons', () => ({ channelId })).map((button, index) =>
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
		headerButtons(channel: FluxerObject | null | undefined, react: JsxRuntime, Button: unknown): unknown {
			if (!channel) return null;
			return buttonsOf('headerButtons', () => ({ channel })).map((button, index) =>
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
		userAreaButtons(react: JsxRuntime, className: string, iconClass: string): unknown {
			return buttonsOf('userAreaButtons', () => ({})).map((button, index) =>
				react.jsx(
					'button',
					{
						type: 'button',
						className,
						title: button.label,
						'aria-label': button.label,
						disabled: button.disabled === true,
						onClick: () => void runAction(button),
						children: react.jsx(iconComponent(button.icon, react), { className: iconClass }),
					},
					`refract-${index}`,
				),
			);
		},
		commandList(original: readonly object[]): readonly object[] {
			// "simple" is Fluxer's word for a command that only writes its content in the message box when picked.
			const added = pluginCommands().map(({ name, description }) => ({ type: 'simple', name: `/${name}`, content: `/${name}`, description }));
			return added.length > 0 ? [...original, ...added] : original;
		},
		/** Undefined when the text is not a plugin's command, null when there is nothing to send, or the text to send. */
		command(channelId: string, text: string): string | null | undefined {
			const [, name, args = ''] = /^\/([\w-]+)(?:\s+([^]*))?$/.exec(text) ?? [];
			if (!name) return undefined;
			const command = pluginCommands().find((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
			if (!command) return undefined;
			let result: unknown;
			void runAction({
				label: `/${name}`,
				run: async () => {
					result = command.run({ channelId, args });
					await result;
				},
			});
			return isString(result) && result.trim() ? result : null;
		},
	};
}
