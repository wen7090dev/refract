# Refract

An open-source client mod for [Fluxer](https://fluxer.com), in the spirit of BetterDiscord and Vencord.
Refract adds plugins to the Fluxer web app (browser extension) and the Fluxer desktop app.

> Refract is not affiliated with or endorsed by Fluxer Platform AB.
> Fluxer [allows modified clients](https://fluxer.com/help/mod-fluxer); the [community guidelines](https://fluxer.com/guidelines) still apply whatever client you use.
> A plugin runs inside the app and can act as you: only install plugins you trust.

Themes are not part of Refract: Fluxer already has themes and Quick CSS built in.

## How it works

- **No `eval`, no CSP removal.** Fluxer's bundles are fetched, patched as text and loaded back as `blob:` scripts, which both Fluxer CSPs already allow.
- **Stable module lookup.** Fluxer publishes `module-map.json` (source path → module id and export names), so plugins can target `fluxer_app/src/...` paths instead of minified names.
- **Desktop install that is easy to undo.** Fluxer's `app.asar` is renamed to `_app.asar` (contents untouched) and a tiny `app.asar` that loads Refract takes its place. Uninstalling puts the original names back. Everything Refract does on startup is logged to `%APPDATA%\Refract\refract.log`.

## Install

Requirements: Node.js 24+, pnpm.

```sh
pnpm install
pnpm build
```

### Browser (web.fluxer.app)

- Chrome / Edge: open `chrome://extensions`, enable developer mode, "Load unpacked", pick `dist/extension`.
- Firefox 128+: open `about:debugging`, "This Firefox", "Load Temporary Add-on", pick `dist/extension/manifest.json`.

### Desktop

```sh
pnpm desktop install      # or: pnpm desktop install --canary
pnpm desktop status
pnpm desktop uninstall
```

Quit Fluxer completely (tray icon → Quit) before `install` and `uninstall`, then start it again.
**Fluxer updates remove Refract**: run `pnpm desktop repair` after each update.
Updating Refract itself (`pnpm build && pnpm desktop repair`) works while Fluxer is running; restart Fluxer to load it.
On desktop, plugin choices and settings are saved in `%APPDATA%\Refract\settings.json` (Fluxer drops unknown `localStorage` keys on startup).

Open the plugin settings with **Ctrl+Alt+Shift+R**, or `Refract.openSettings()` in the dev tools console.

## Writing a plugin

Built-in plugins live in `packages/core/src/plugins/builtin/`. A plugin can rewrite Fluxer's code (patches), hook objects at runtime, and read Fluxer's stores:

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
  start({ modules, settings, logger }) {
    const presence = modules.storeOf('fluxer_app/src/features/presence/state/Presence.ts');
    logger.info('presence store', presence, settings.get('loud'));
  },
});
```

- `find` locates the module, `match`/`replace` rewrite it. `\i` matches any identifier, `$self` refers to your plugin object.
- `module` is optional at runtime but lets `pnpm verify-patches` check the patch against the real bundles.
- Patches apply at load time: enabling or disabling a plugin with patches needs a reload.

On desktop you can also drop a plain `.js` file in the Refract plugins folder (`%APPDATA%\Refract\plugins` on Windows) that calls `Refract.plugins.register(Refract.definePlugin({...}))`.

## Development

| Command | What it does |
| --- | --- |
| `pnpm build` / `pnpm build:dev` | Build the renderer, the extension and the desktop payload into `dist/` |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm verify-patches` | Check every built-in patch against the installed desktop app and the live web app |
| `pnpm smoke` | Load the installed Fluxer renderer in headless Chrome, with and without Refract, under the desktop CSP |

## License

[AGPL-3.0-or-later](LICENSE). See [NOTICE](NOTICE) for credits.
