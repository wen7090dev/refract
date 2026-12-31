<p align="center"><img src="assets/banner.png" alt="Refract, open-source client mod for Fluxer" width="720"></p>

# Refract

An open-source client mod for [Fluxer](https://fluxer.com), in the spirit of BetterDiscord and Vencord.
Refract adds plugins to the Fluxer desktop app and to the web app (through a browser extension).

> Refract is not affiliated with or endorsed by Fluxer Platform AB.
> Fluxer [allows modified clients](https://fluxer.com/help/mod-fluxer); its [community guidelines](https://fluxer.com/guidelines) still apply whatever client you use.
> A plugin runs inside the app and can act as you: only install plugins you trust.

Themes are not part of Refract: Fluxer already has themes and Quick CSS built in.

The [wiki](../../wiki) has the full guides: installation, every plugin, writing your own, and troubleshooting.

- [Features](#features)
- [Plugins](#plugins)
- [Install](#install)
- [Using Refract](#using-refract)
- [Updates](#updates)
- [Writing a plugin](#writing-a-plugin)
- [Plugin API](#plugin-api)
- [How it works](#how-it-works)
- [Development](#development)
- [Security](#security)
- [Troubleshooting](#troubleshooting)
- [Community](#community)
- [License and credits](#license-and-credits)

## Features

- **Plugins as plain files.** Every plugin, including the ones Refract ships, is a single `.js` file in the plugins folder. You can read it, change it or delete it.
- **Settings inside Fluxer.** A **Refract** tab in Fluxer's user settings turns plugins on and off and shows their options.
- **Desktop and web.** The same plugins run in the Fluxer desktop app (Windows installer) and on web.fluxer.app (Chrome, Edge, Firefox 128+).
- **Updates itself.** Refract tells you inside Fluxer when a new version is out, on the Stable or Beta channel you choose, and installs it in one click on desktop.
- **Survives Fluxer updates.** On Windows, Refract puts itself back after Fluxer updates itself.
- **Easy to undo.** Uninstalling restores Fluxer's files exactly as they were. A safe mode starts Fluxer without Refract.
- **No `eval`, no CSP removal.** Fluxer's security policy stays in place.
- **No runtime dependencies.** Everything that runs inside Fluxer is Refract's own code.

## Plugins

| Plugin | File | What it does |
| --- | --- | --- |
| **NoReplyPing** | `no-reply-ping.js` | Replies no longer mention the author by default. Shift+Reply still does (can be turned off). |
| **SilentTyping** | `silent-typing.js` | Other people no longer see "… is typing" while you write. You still see it for yourself. |
| **MemberCount** | `member-count.js` | Shows how many members are online, and in total, under the community name. |
| **ClearURLs** | `clear-urls.js` | Removes tracking parameters (`utm_*`, `fbclid`, `si=`…) from links in the messages you send or edit. Code is left alone. |
| **ReadAll** | `read-all.js` | Adds a button above your communities that marks every channel as read, with an optional confirmation. |
| **ShowMeYourName** | `show-me-your-name.js` | Shows the username next to the nickname in the chat (`Nickname @username` or `Nickname (username)`). |

Their sources are in [`plugins/`](plugins). Each one is built into its own file in `dist/plugins/` and attached to every [release](../../releases).

## Install

### Desktop (Windows)

1. Download `Refract-Installer.exe` from the [latest release](../../releases/latest).
2. Run it and pick **Install or repair**. It closes Fluxer if needed and can start it again.
3. Download the plugins you want (the `.js` files of the same release) and put them in the plugins folder:
   **User settings → Refract → Open plugins folder**, or `%APPDATA%\Refract\plugins`.
4. Restart Fluxer, then turn the plugins on in **User settings → Refract**.

The installer only installs Refract itself: plugins are always separate files that you choose.

Windows SmartScreen may warn about an unknown publisher, because the installer is not code-signed.
Click **More info → Run anyway**, or build the installer yourself (see [Development](#development)).

The installer also works from a terminal:

```powershell
Refract-Installer.exe install     # or: repair, uninstall, status
Refract-Installer.exe install --canary
```

### Browser (web.fluxer.app)

1. Download `Refract-extension.zip` from the [latest release](../../releases/latest) and unzip it.
2. Load it:
   - **Chrome / Edge**: open `chrome://extensions`, turn on developer mode, click **Load unpacked** and pick the unzipped folder.
   - **Firefox 128+**: open `about:debugging`, **This Firefox**, **Load Temporary Add-on**, and pick `manifest.json`.
3. Open [web.fluxer.app](https://web.fluxer.app). The extension comes with the plugins listed above; they are in its `plugins/` folder and start turned off.

### macOS and Linux

The desktop installer is Windows only for now. From the sources, `pnpm desktop install` also finds Fluxer in
`/Applications` on macOS and in `/opt` or `/usr/lib` on Linux, but automatic repair after updates is Windows only.

## Using Refract

- **Settings**: **User settings → Refract**, or press **Ctrl+Alt+Shift+R** anywhere in Fluxer.
- **Plugins that rewrite Fluxer's code** (NoReplyPing, SilentTyping, ClearURLs) need a reload after being turned on or off. The settings tab says when.
- **Backups**: **Export settings** saves which plugins are on and their options to a file (on desktop, in the `backups` folder next to
  `plugins`). **Import settings** restores such a file; reload Fluxer afterwards.
- **After a Fluxer update**, a plugin whose code changes no longer match Fluxer is turned off on its own, with a message in the
  settings tab, instead of running half-patched. It comes back once Refract or the plugin is updated.
- **Automatic safe mode**: if Fluxer does not finish starting three times in a row, the next start has every plugin turned off and
  a yellow banner says so. **Reload with plugins** tries again.
- **Plugins folder**: `%APPDATA%\Refract\plugins` (Windows), `~/Library/Application Support/Refract/plugins` (macOS), `~/.config/refract/plugins` (Linux).
  Files are loaded in alphabetical order when Fluxer starts.
- **Removing a plugin**: delete its file. Refract never puts back a plugin you deleted.
- **Settings file**: `settings.json` in the same folder as `plugins`. On the web, settings are stored in the browser.
- **Fluxer updates** replace Fluxer's files and remove Refract. When you quit Fluxer, a small hidden script waits for the
  update to finish and puts Refract back once Fluxer is closed. Without an update it stops after about a minute.
  If something goes wrong, run the installer again and pick **Install or repair**.

## Updates

Open **User settings → Refract**. The **Updates** box shows your version and lets you choose:

- **Update channel**: **Stable** only gets tested releases. **Beta** also gets early versions (`1.2.0-beta.1`…), which may break.
  Going back to Stable never downgrades you: you keep your version until a newer stable one is out.
- **Check automatically**: on by default, 20 seconds after Fluxer starts and then every 6 hours. **Check now** checks right away.

When a new version is out, a banner appears at the top of Fluxer, like Fluxer's own banners. **What's new** shows the release notes
without leaving Fluxer.

- **Desktop**: click **Update**, then **Reload**. Refract downloads the new version from this repository's GitHub releases,
  checks every file against the release's `SHA256SUMS` and only then replaces its files. The official plugins you have installed
  are updated at the same time; your own plugins are never touched.
- **Browser**: click **Download** to get the new `Refract-extension.zip`, then load it again.

Update checks only contact `api.github.com` and `github.com`. Turn off **Check automatically** to never contact them.

## Writing a plugin

A plugin is one JavaScript file that registers itself with the global `Refract` object.
Save this as `hello-world.js` in the plugins folder and restart Fluxer:

```js
Refract.plugins.register(
  Refract.definePlugin({
    id: 'hello-world',
    name: 'HelloWorld',
    description: 'Logs the page you are on in the dev tools console (Ctrl+Shift+I).',
    authors: ['you'],
    version: '1.0.0',
    settings: {
      greeting: { type: 'string', label: 'Greeting', default: 'Hello from Refract', maxLength: 80 },
    },

    start({ logger, settings, onStop }) {
      let last = '';
      const timer = setInterval(() => {
        if (location.pathname === last) return;
        last = location.pathname;
        logger.info(`${settings.get('greeting')}, you are on ${last}`);
      }, 1000);
      onStop(() => clearInterval(timer));
    },
  }),
);
```

The same file is in [`examples/plugins/hello-world.js`](examples/plugins/hello-world.js).
From a copy of this repository, `pnpm new-plugin my-plugin --standalone` writes such a file straight into your plugins folder.

Good habits:

- Undo everything in `stop`, or register it with `onStop`: the user can turn your plugin off at any time.
- Use [hooks](#hooks) rather than patches whenever one fits: Refract keeps them working when Fluxer changes.
- Methods that patched code calls through `$self` run inside Fluxer. Catch your own errors there, and behave like Fluxer
  would when your plugin is stopped (the patched code stays until the next reload).
- Prefer reading what Fluxer already puts in the page (`data-flx-*` attributes, such as `data-flx-message-id` or
  `data-flx-author-username`) over class names, which change with every Fluxer build.

### Hooks

Hooks (Refract 0.4.0 and later) let a plugin act on what happens in Fluxer without touching its code:

```js
hooks: {
  messageSend: ({ content }) => content.replaceAll(':shrug:', '¯\\_(ツ)_/¯'),
},
```

| Hook | Event | Return |
| --- | --- | --- |
| `event` | `{ type, data }` | Nothing. Everything Fluxer receives live: `MESSAGE_CREATE`, `PRESENCE_UPDATE`… |
| `channelSelect` | `{ guildId, channelId }` | Nothing. A channel was opened. |
| `typing` | `{ channelId }` | `false`: other people are not told that you are typing. |
| `reply` | `{ shiftKey, mention }` | `true` or `false`: whether the reply mentions its author. |
| `messageSend` | `{ channelId, content }` | The new text. |
| `messageEdit` | `{ channelId, messageId, content }` | The new text. |
| `messageDelete` | `{ channelId, messageId }` | `false`: your message is not deleted. |
| `reaction` | `{ channelId, messageId, emoji, added }` | `false`: your reaction is not added or removed. |
| `fileUpload` | `{ channelId, files }` | The files to attach instead. |
| `voiceJoin` | `{ guildId, channelId }` | `false`: you do not join. |
| `voiceLeave` ² | `{}` | `false`: you stay in the call. |
| `voiceToggle` ² | `{ kind, enabled }` | `false`: you are not muted, deafened or the opposite. |
| `callStart` ² | `{ channelId, silent }` | `false`: you do not call. |
| `incomingCall` ² | `{ channelId }` | `false`: the call is not shown and does not ring. |
| `screenShare` ² | `{}` | `false`: your screen is not shared. |
| `guildLeave` ² | `{ guildId }` | `false`: you stay in the community. |
| `messageBookmark` ² | `{ messageId, saved }` | `false`: your bookmarks do not change. |
| `pollVote` ² | `{ channelId, messageId, answerIds }` | `false`: your vote does not change. |
| `messageDoubleClick` ² | `{ message }` | `false`: Fluxer ignores the double click. |
| `profileOpen` ² | `{ userId, guildId }` | `false`: the profile does not open. |
| `mediaOpen` ² | `{ items, index, channelId, messageId }` | `false`: the image or video does not open. |
| `channelRead` ² | `{ channelId, messageId, manual }` | `false`: the channel stays unread. |
| `messagePin` ² | `{ channelId, messageId, pinned }` | `false`: the message is not pinned or unpinned. |
| `messageForward` ² | `{ channelIds, channelId, messageId, comment }` | `false`: the message is not forwarded. |
| `draftSave` ² | `{ channelId, content }` | `false`: what you typed is not kept for later. |
| `noteSave` ² | `{ userId, note }` | The text to save. |
| `soundboardPlay` ² | `{ channelId, soundId }` | `false`: the sound is not played. |
| `streamWatch` ² | `{ channelId, userId }` | `false`: the stream does not open. |
| `inviteAccept` ² | `{ code }` | `false`: you do not join. |
| `relationship` ² | `{ action, userId, username }` | `false`: no friend request, block, etc. |
| `status` ² | `{ status }` | The status that other people see. |
| `messageRender` | `{ channelId, messageId, authorId, content }` | The text to show. |
| `messageVisible` ² | `{ message }` | `false`: the message is hidden on your side. |
| `messageHighlight` ² | `{ message, highlighted }` | `true`: the message is highlighted like a mention; `false`: it is not. |
| `attachmentVisible` ² | `{ message, attachment }` | `false`: the file is hidden. |
| `reactionVisible` ² | `{ message, emoji, count }` | `false`: the reaction is hidden. |
| `spoiler` ² | `{ channelId }` | `false`: images, files and embeds marked as spoilers are shown right away. |
| `channelName` ² | `{ channel, name }` | The name to show in the channel list. |
| `channelVisible` ² | `{ channel }` | `false`: the channel is hidden from the list. |
| `userStatus` ² | `{ userId, status }` | The status to show for them: `online`, `idle`, `dnd` or `offline`. |
| `displayName` ² | `{ userId, guildId, channelId, name }` | The name to show. |
| `nameTag` ² | `{ message, name }` | A short text to add after the author's name. |
| `memberTag` ² | `{ userId, guildId, name }` | A short text to add after a name in the member list. |
| `nameColor` ² | `{ userId, guildId }` | A CSS color. |
| `avatar` ² | `{ userId, guildId }` | The address of another image. |
| `timestamp` ² | `{ date, style }` | The text to show. |
| `embedVisible` ² | `{ message, embed }` | `false`: the embed is hidden. |
| `userTyping` ² | `{ channelId, userId }` | `false`: they are not shown as typing. |
| `toast` ² | `{ type, text }` | `false`: Fluxer's short message is hidden. |
| `windowTitle` ² | `{ title }` | The title to show. |
| `badge` ² | `{ count }` | The number to show on the app's icon. |
| `notification` | `{ title, body, url }` | `false` to hide it, or `{ title, body }`. |
| `sound` | `{ type }` | `false`: the sound is not played. |
| `linkOpen` | `{ url }` | Another address, or `false` to open nothing. |
| `copyText` | `{ text }` | The text to copy instead. |
| `contextMenu` | `{ kind, message, user, channel, thread, guild }` | Items to add: `{ label, run, icon?, danger?, disabled? }`. |
| `messageButtons` | `{ message }` | Buttons to add: `{ label, run, icon, disabled? }`. |
| `composerButtons` | `{ channelId }` | Buttons to add: `{ label, run, icon, disabled? }`. |
| `headerButtons` ² | `{ channel }` | Buttons to add: `{ label, run, icon, disabled? }`. |
| `userAreaButtons` ² | `{}` | Buttons to add: `{ label, run, icon, disabled? }`. |
| `codeButtons` ² | `{ code, language }` | Buttons to add: `{ label, run, icon, disabled? }`. |
| `messageFooter` ² | `{ message }` | A text or an element to show below the message. |
| `profileContent` ² | `{ user }` | A text or an element to show in the profile card. |
| `commands` ² | `{}` | Slash commands to add: `{ name, description, run }`. |

² Refract 0.5.0 and later.

The [wiki](https://github.com/wen7090dev/refract/wiki/Hooks) explains each one.

- The second argument is the plugin's [context](#context-passed-to-start-and-stop). Returning nothing changes nothing.
- Several plugins can use the same hook: each one receives what the previous one returned. One that throws is skipped.
- The code that ties hooks to Fluxer is in one file, [`hooks.ts`](packages/core/src/plugins/hooks.ts). When a Fluxer update breaks
  a hook, fixing it there and updating Refract repairs every plugin that uses it.
- As with patches, turning such a plugin on or off needs a reload.

### Patching Fluxer's code

When no hook fits, a plugin can rewrite parts of Fluxer before they run. A Fluxer update can break a patch, and only an update of
the plugin repairs it:

```js
Refract.plugins.register(
  Refract.definePlugin({
    id: 'my-plugin',
    name: 'MyPlugin',
    description: 'Logs every click on Reply.',
    authors: ['you'],
    version: '1.0.0',
    patches: [
      {
        find: 'handleReply:',
        module: 'fluxer_app/src/features/channel/components/MessageActionUtils.tsx',
        replacement: { match: /handleReply:(\i)=>\{/, replace: '$&$self.onReply($1);' },
      },
    ],
    onReply(event) {
      console.log('reply clicked', event);
    },
  }),
);
```

- `find` (a string or a regular expression) picks the module to change. It should match only one module.
- `match` / `replace` rewrite it. `\i` matches any JavaScript identifier, `$self` is your plugin object, `$&`, `$1`… work as in `String.replace`.
- `replacement` can be a list. Either all of its replacements apply, or none does.
- `module` is the module's source path. It is optional at runtime, but `pnpm verify-patches` uses it to check the patch against the real Fluxer.
- Patches are applied while Fluxer loads, so turning such a plugin on or off needs a reload.

### Plugins in this repository

The plugins shipped with Refract are written in TypeScript in [`plugins/`](plugins), one file per plugin, named after its id:

```ts
import { definePlugin } from '../packages/core/src/plugins/types.ts';

export default definePlugin({
  id: 'my-plugin',
  // ...
});
```

`pnpm build` turns each one into `dist/plugins/<id>.js`, a readable file that registers itself.
To add one, run `pnpm new-plugin <id>`: it writes `plugins/<id>.ts` and a test in `plugins/test/`. The build, the extension
and `verify-patches` pick it up automatically.

**Development loop**: install your build once (`pnpm build`, then `pnpm desktop install`), start Fluxer with
`--remote-debugging-port=9339`, and run `pnpm dev`. Every time you save a file in `packages/` or `plugins/`, it rebuilds,
copies the result into Refract's folder and reloads Fluxer. Without the debugging port, press Ctrl+R in Fluxer instead.

## Plugin API

### Plugin definition

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Lowercase letters, digits and dashes, starting with a letter (2 to 41 characters). Must be unique. |
| `name`, `description`, `version` | `string` | Shown in the settings tab. |
| `authors` | `string[]` | Shown in the settings tab. |
| `settings` | `object` | Options shown in the settings tab, see below. |
| `hooks` | `object` | Functions called when something happens in Fluxer, see [Hooks](#hooks). |
| `patches` | `array` | Code rewrites, see [Patching Fluxer's code](#patching-fluxers-code). |
| `actions` | `array` | Buttons on the plugin's card in the settings tab while it runs: `{ label, run(context) }`. |
| `enabledByDefault` | `boolean` | Turned on until the user decides otherwise. Default `false`. |
| `start(context)` | function, may be `async` | Called when the plugin is turned on, and at startup when it is on. |
| `stop(context)` | function | Called when the plugin is turned off. |

Any other field (such as `onReply` above) is kept on the plugin object and reachable from patches as `$self`.

### Settings

```js
settings: {
  enabled: { type: 'boolean', label: 'Enabled', default: true },
  name: { type: 'string', label: 'Name', default: '', maxLength: 40 },
  size: { type: 'number', label: 'Size', default: 12, min: 8, max: 32 },
  mode: { type: 'select', label: 'Mode', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
}
```

Every setting also accepts a `description`. Values are read with `settings.get(key)` and written with `settings.set(key, value)`.
`settings.onChange((key) => …)` is called after any change, including from the settings tab, and returns a function that stops it.

### Context passed to `start` and `stop`

| Member | Description |
| --- | --- |
| `id` | The plugin id. |
| `logger.info / warn / error` | Console output prefixed with `[Refract:<id>]`. |
| `settings.get(key)`, `settings.set(key, value)`, `settings.all()`, `settings.onChange(listener)` | The plugin's settings. |
| `patcher.before(object, method, (self, args) => newArgs?)` | Runs before a method, can change its arguments. |
| `patcher.after(object, method, (self, args, result) => newResult?)` | Runs after a method, can change its result. |
| `patcher.instead(object, method, (self, args, original) => result)` | Replaces a method. |
| `modules` | Lookups in Fluxer's loaded modules, see below. |
| `data.read(name)`, `data.write(name, value)`, `data.remove(name)`, `data.clear()` | JSON values kept between restarts. On desktop they are files in `%APPDATA%\Refract\data\<id>\`; in the browser, browser storage. |
| `data.files` | Desktop only, `null` in the browser: `read(name)` / `write(name, bytes)` for binary files, `list()`, `size()`, `openFolder()`. |
| `ui.openDialog({ title, subtitle?, body, actions?, onClose? })` | Opens a dialog styled like Refract's settings, returns a function that closes it. |
| `ui.toast(message, type?)` | Shows one of Fluxer's short messages. `type` is `'success'` or `'error'`. |
| `onStop(cleanup)` | Registers a function to run when the plugin stops. |

Everything registered through `patcher` and `onStop` is undone automatically when the plugin stops.
Data names are flat file names (letters, digits, `_`, `.` and `-`): a plugin can only reach its own folder.

### Module lookups (`context.modules` and `Refract.modules`)

| Function | Description |
| --- | --- |
| `ready()` | Resolves once the module map is loaded (or known to be missing). |
| `byPath(path)` | Exports of a module by its source path, e.g. `fluxer_app/src/features/guild/state/GuildCount.ts`. |
| `storeOf(path)` | The default export of a module, usually a store. |
| `findByProps(...names)` | First loaded export that has all these properties. |
| `findByCode(...snippets)` | Exports of the first loaded module whose source contains all these snippets. |
| `waitForStore(path, methods, timeoutMs?)` | Waits for a store by source path or, when the path is unknown, by the names of its methods. `null` if it never shows up. |
| `waitFor(find, timeoutMs?)` | Calls `find` as modules load, until it returns something. Rejects after the timeout (30 s by default). |

Lookups only return modules Fluxer has already loaded: Refract never runs a Fluxer module itself, because running one
out of order can leave it half-initialised and crash the app. Source paths come from the `module-map.json` that the
desktop app ships. The web app does not always serve it: `waitForStore` handles both, as in MemberCount.

### Global `Refract` object

| Member | Description |
| --- | --- |
| `Refract.version` | Refract's version. |
| `Refract.definePlugin(definition)` | Returns the definition unchanged (gives editors type hints). |
| `Refract.plugins.register(plugin)` | Adds a plugin. |
| `Refract.plugins.list()` | State of every plugin (enabled, running, broken, patch reports, last error). |
| `Refract.plugins.setEnabled(id, enabled)` | Turns a plugin on or off. |
| `Refract.openSettings()` | Opens the plugin settings. |
| `Refract.safeMode` | `true` when this start is in automatic safe mode (plugins off). |

## How it works

- **Loading.** On desktop, Fluxer's `app.asar` is renamed to `_app.asar` (its contents are untouched) and a tiny `app.asar` takes its place. It loads Refract's Electron code, then starts the real Fluxer. A preload script injects `renderer.js` (the core) into the page, then each `.js` file of the plugins folder. Fluxer's page is sandboxed and stays so: the preload has no access to files and asks the main process, which only answers Fluxer's own pages. In the browser, the extension injects the same files at `document_start`.
- **Patching without `eval`.** Refract captures the bundler's module table, fetches Fluxer's script chunks before they run, rewrites them as text with the plugins' patches, and loads them back as `blob:` scripts, which Fluxer's content security policy already allows.
- **Stable targets.** Plugins target source paths such as `fluxer_app/src/...` through `module-map.json` instead of minified names, so they survive most Fluxer updates. A daily CI job checks every patch against the live web app.

```text
packages/core/       runtime injected into the page: module capture, patch engine, plugin manager, settings UI
packages/desktop/    Electron payload (main, preload), installer and CLI
packages/extension/  browser extension manifest (MV3)
plugins/             plugins shipped with Refract, one file each (tests in plugins/test/)
examples/plugins/    single-file plugin example
scripts/             build, installer, release files, security check, patch verification, smoke test
assets/              logo and banner
```

## Development

Requirements: Node.js 24 or later and pnpm. Node runs the TypeScript scripts directly, there is no compile step besides the build.

```powershell
pnpm install
pnpm build
pnpm desktop install    # installs your build into the Fluxer desktop app (quit Fluxer first)
```

| Command | What it does |
| --- | --- |
| `pnpm build` / `pnpm build:dev` | Builds the core, the plugins, the extension and the desktop payload into `dist/` (`build:dev`: not minified, with source maps). |
| `pnpm dev [--port 9339]` | Rebuilds on every change, copies the build into the installed Refract and reloads Fluxer (see [Plugins in this repository](#plugins-in-this-repository)). |
| `pnpm new-plugin <id> [--name Name] [--standalone]` | Creates a plugin and its test from a template, or with `--standalone` a single `.js` file in your plugins folder. |
| `pnpm build:installer` | Builds `dist/installer/Refract-Installer.exe` (Node single executable application). Run `pnpm build` first. |
| `pnpm desktop install \| repair \| uninstall \| status [--canary] [--resources <dir>]` | Same as the installer, from the sources. Also copies the plugins from `dist/desktop/plugins`. |
| `pnpm test` | Unit tests (Vitest). |
| `pnpm typecheck` | TypeScript in strict mode. |
| `pnpm verify-patches [--web] [--desktop]` | Checks every patch against the installed desktop app and the live web app. Run it first after a Fluxer update. |
| `pnpm smoke` | Loads the installed Fluxer in headless Chrome, with and without Refract, under the desktop security policy, and compares both. |
| `pnpm security` | Security check, run before every release (see below). |
| `pnpm release-assets` | Gathers the files the in-app updater downloads, with their `SHA256SUMS`, into `dist/release/`. |

**Debugging the real app**: start `Fluxer.exe --remote-debugging-port=9339` and open `chrome://inspect`.
Refract's startup log is `%APPDATA%\Refract\refract.log`.

**Continuous integration** runs the type check, tests, build, security check and patch verification on every push and
every day. Pushing a `v*` tag builds the installer, the extension, the plugins and the update files on Windows and publishes them as a
GitHub release. A tag with a suffix, such as `v0.3.0-beta.1`, is published as a pre-release: only the Beta channel offers it.

**Releasing**:

Set the version in `package.json` first (`0.3.0`, or `0.3.0-beta.1` for a beta), then:

```powershell
pnpm security
git commit -am "chore: release 0.3.0"
git tag v0.3.0
git push origin main --tags
```

## Security

`pnpm security` runs before every release, locally and in CI, and fails when it finds:

- something that looks like a secret (API keys, tokens, private keys, hard-coded passwords) in a tracked file;
- a file that must not be published (`.env`, keys, Refract's own `settings.json` or log, `node_modules`, `dist`);
- `eval` or `new Function` in the code that runs inside Fluxer;
- a dependency with a known vulnerability (`pnpm audit`).

Plugins run with the same rights as Fluxer's own code: they can read your messages and act as you.
Only install plugins from people you trust, and read a plugin's file before adding it.

To report a vulnerability in Refract, please open a [private security advisory](../../security/advisories/new) instead of a public issue.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Fluxer does not start after installing | Start it with `REFRACT_DISABLE=1` (safe mode), then run the installer and pick **Uninstall** or **Install or repair**. |
| The Refract tab is missing | Check `%APPDATA%\Refract\refract.log`. After a Fluxer update, run the installer and pick **Install or repair**. |
| A plugin does nothing | Open the dev tools (Ctrl+Shift+I) and look for `[Refract:<id>]` messages. The settings tab says when a plugin was turned off because Fluxer changed: check for an update, or open an issue. |
| A yellow "safe mode" banner | Fluxer did not finish starting three times in a row, so plugins are off for this start. Click **Reload with plugins**; if it happens again, turn plugins off one by one to find the culprit. |
| "Fluxer is using its files" | Quit Fluxer completely (tray icon → Quit) and try again. |

Safe mode on Windows:

```powershell
$env:REFRACT_DISABLE = '1'; & "$env:LOCALAPPDATA\fluxer_desktop\current\Fluxer.exe"
```

## Community

Join the Refract community on Fluxer: **https://fluxer.gg/wAbekZU1**

Installation help, plugin showcase and requests, development, and chat in English, French, Spanish, German and Portuguese.
Bugs and feature requests are also welcome as [GitHub issues](../../issues).

## License and credits

Refract is licensed under the [GNU AGPL v3.0 or later](LICENSE).

The patching approach (capturing the bundler's module table, then rewriting module sources with find-and-replace patches)
follows [Fluke](https://github.com/TheKodeToad/Fluke) by TheKodeToad, which itself credits Vencord. The NoReplyPing and
MemberCount ideas come from Fluke. See [NOTICE](NOTICE).

"Fluxer" is a trademark of Fluxer Platform AB, used here only to say what Refract is for.
