# Refract

An open-source client mod for [Fluxer](https://fluxer.com), in the spirit of BetterDiscord and Vencord.
Refract adds plugins to the Fluxer desktop app and to the web app (browser extension).

> Refract is not affiliated with or endorsed by Fluxer Platform AB.
> Fluxer [allows modified clients](https://fluxer.com/help/mod-fluxer); the [community guidelines](https://fluxer.com/guidelines) still apply whatever client you use.
> A plugin runs inside the app and can act as you: only install plugins you trust.

Themes are not part of Refract: Fluxer already has themes and Quick CSS built in.

## Plugins

| Plugin | What it does |
| --- | --- |
| **NoReplyPing** | Replies no longer mention the author by default. Shift+Reply still does (optional). |
| **SilentTyping** | Other people no longer see "… is typing" while you write. |
| **MemberCount** | Shows how many members are online, and in total, next to the community name. |

Turn them on in **User settings → Refract → Plugins** (or press **Ctrl+Alt+Shift+R**).

## Install

### Desktop (Windows)

1. Download `Refract-Installer.exe` from the [releases](../../releases).
2. Run it and pick **Install or repair**. It closes Fluxer if needed and can start it again.

Windows SmartScreen may warn about an unknown publisher: the installer is not code-signed yet.
You can also run it from a terminal: `Refract-Installer.exe install | repair | uninstall | status [--canary]`.

**Fluxer updates**: an update replaces Fluxer's files and removes Refract. When you quit Fluxer, Refract starts a small
hidden script that waits for the update and puts Refract back once Fluxer is closed. If something goes wrong,
run the installer again and pick **Install or repair**.

**Safe mode**: start Fluxer with the environment variable `REFRACT_DISABLE=1` to run it without Refract.
Startup logs are in `%APPDATA%\Refract\refract.log`, settings in `%APPDATA%\Refract\settings.json`.

### Browser (web.fluxer.app)

Download `Refract-extension.zip` from the releases and unzip it, or build it yourself (below).

- Chrome / Edge: open `chrome://extensions`, enable developer mode, "Load unpacked", pick the folder.
- Firefox 128+: open `about:debugging`, "This Firefox", "Load Temporary Add-on", pick `manifest.json`.

## How it works

- **No `eval`, no CSP removal.** Fluxer's bundles are fetched, patched as text and loaded back as `blob:` scripts, which both Fluxer CSPs already allow.
- **Stable module lookup.** The desktop app ships `module-map.json` (source path → module id and export names), so plugins can target `fluxer_app/src/...` paths instead of minified names. The web app does not always serve it; plugins then fall back to searching by properties.
- **Never runs Fluxer's modules out of order.** Lookups only return modules Fluxer already loaded.
- **Desktop install that is easy to undo.** Fluxer's `app.asar` is renamed to `_app.asar` (contents untouched) and a tiny `app.asar` that loads Refract takes its place. Uninstalling puts the original names back.

## Writing a plugin

### As a single file (desktop)

Click **Open plugins folder** in the Refract settings tab, drop a `.js` file in it and reload Fluxer.
See [examples/plugins/hello-world.js](examples/plugins/hello-world.js).

### Built in

Built-in plugins live in `packages/core/src/plugins/builtin/`. A plugin can rewrite Fluxer's code (patches), hook objects at runtime and read Fluxer's stores:

```ts
import { definePlugin } from '../types.ts';

export default definePlugin({
  id: 'my-plugin',
  name: 'MyPlugin',
  description: 'What it does.',
  authors: ['you'],
  version: '1.0.0',
  settings: {
    loud: { type: 'boolean', label: 'Log loudly', default: false },
  },
  patches: [
    {
      find: 'handleReply:',
      module: 'fluxer_app/src/features/channel/components/MessageActionUtils.tsx',
      replacement: { match: /handleReply:(\i)=>\{/, replace: '$&$self.onReply($1);' },
    },
  ],
  onReply(event: unknown) {
    console.log('reply clicked', event);
  },
  async start({ modules, settings, logger }) {
    const presence = await modules.waitFor(() => modules.storeOf('fluxer_app/src/features/presence/state/Presence.ts'));
    logger.info('presence store', presence, settings.get('loud'));
  },
});
```

- `find` locates the module, `match`/`replace` rewrite it. `\i` matches any identifier, `$self` refers to your plugin object.
- When a patch has several replacements, either all of them apply or none does.
- `module` is optional at runtime but lets `pnpm verify-patches` check the patch against the real bundles.
- Patches apply at load time: enabling or disabling a plugin with patches needs a reload.

## Development

Requirements: Node.js 24+, pnpm.

| Command | What it does |
| --- | --- |
| `pnpm install` | Install dev dependencies |
| `pnpm build` / `pnpm build:dev` | Build the renderer, the extension and the desktop payload into `dist/` |
| `pnpm build:installer` | Build `dist/installer/Refract-Installer.exe` (Node single executable) |
| `pnpm desktop install \| repair \| uninstall \| status` | Same as the installer, from the sources |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm verify-patches` | Check every built-in patch against the installed desktop app and the live web app |
| `pnpm smoke` | Load the installed Fluxer renderer in headless Chrome, with and without Refract, under the desktop CSP |

CI runs the checks on every push and every day against web.fluxer.app, and publishes a release for `v*` tags.

## License

[AGPL-3.0-or-later](LICENSE). See [NOTICE](NOTICE) for credits.
