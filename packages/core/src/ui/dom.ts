export const STYLE_ID = 'refract-settings-style';

const CSS = `
.refract-backdrop { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center;
  padding: 16px; background: rgb(0 0 0 / 0.6); }
.refract-dialog { width: min(640px, 100%); max-height: min(80vh, 720px); overflow: auto; border-radius: 12px;
  padding: 20px; background: var(--background-primary, #1e1f24); color: var(--text-primary, #f2f3f5);
  font: 14px/1.45 var(--font-sans, system-ui, sans-serif); box-shadow: 0 16px 48px rgb(0 0 0 / 0.4); }
.refract-tab { color: var(--text-primary, #f2f3f5); font: 14px/1.45 var(--font-sans, system-ui, sans-serif); }
.refract-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.refract-header h2 { margin: 0; font-size: 18px; }
.refract-close { border: 0; border-radius: var(--radius-md, 6px); padding: 6px 10px; cursor: pointer;
  background: var(--background-modifier-hover, #2b2d33); color: inherit; }
.refract-plugin { border-top: 1px solid var(--background-modifier-accent, #3a3c43); padding: 12px 0; }
.refract-plugin-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.refract-plugin h3 { margin: 0 0 2px; font-size: 15px; }
.refract-muted { margin: 0; color: var(--text-secondary, #b5bac1); }
.refract-notice { margin: 6px 0 0; color: var(--status-warning, #f0b232); }
.refract-error { margin: 6px 0 0; color: var(--status-danger, #f23f43); }
.refract-intro { margin-bottom: 8px; }
.refract-setting-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.refract-switch { appearance: none; position: relative; flex-shrink: 0; width: 40px; height: 24px; margin: 0;
  border-radius: var(--radius-full, 999px); background: var(--background-modifier-accent, #4e5058); cursor: pointer;
  transition: background-color 0.15s ease; }
.refract-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px;
  border-radius: 50%; background: #fff; transition: transform 0.15s ease; }
.refract-switch:checked { background: var(--brand-primary, #4641d9); }
.refract-switch:checked::after { transform: translateX(16px); }
.refract-switch:focus-visible { outline: 2px solid var(--brand-primary-light, #8a87ff); outline-offset: 2px; }
.refract-empty { padding: 12px 0; color: var(--text-secondary, #b5bac1); }
.refract-setting { display: grid; gap: 4px; margin: 10px 0 0 4px; }
.refract-setting input[type="text"], .refract-setting input[type="number"], .refract-setting select {
  max-width: 280px; padding: 6px 8px; border-radius: var(--radius-md, 6px); border: 1px solid var(--background-modifier-accent, #3a3c43);
  background: var(--background-secondary, #2b2d33); color: inherit; }
.refract-options { margin-top: 8px; }
.refract-options summary { display: inline-flex; align-items: center; gap: 8px; padding: 4px 8px 4px 4px; border-radius: var(--radius-md, 6px);
  cursor: pointer; list-style: none; color: var(--text-secondary, #b5bac1); }
.refract-options summary::-webkit-details-marker { display: none; }
.refract-options summary::before { content: ""; width: 6px; height: 6px; margin: 0 3px; border: solid currentcolor; border-width: 0 2px 2px 0;
  transform: rotate(-45deg); transition: transform 0.15s ease; }
.refract-options[open] summary::before { transform: rotate(45deg); }
.refract-options summary:hover { background: var(--background-modifier-hover, #2b2d33); }
.refract-options summary:focus-visible { outline: 2px solid var(--brand-primary-light, #8a87ff); outline-offset: 2px; }
.refract-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.refract-secondary { border: 0; border-radius: var(--radius-md, 6px); padding: 8px 12px; cursor: pointer;
  background: var(--background-modifier-hover, #2b2d33); color: var(--text-primary, #f2f3f5); }
.refract-reload { border: 0; border-radius: var(--radius-md, 6px); padding: 8px 12px; cursor: pointer;
  background: var(--brand-primary, #4641d9); color: var(--text-on-brand-primary, #fff); }
.refract-updates { display: grid; gap: 8px; padding: 12px; margin-bottom: 12px; border-radius: 8px;
  background: var(--background-secondary, #2b2d33); }
.refract-updates h3 { margin: 0; font-size: 15px; }
.refract-updates-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.refract-updates select { padding: 6px 8px; border-radius: var(--radius-md, 6px); border: 1px solid var(--background-modifier-accent, #3a3c43);
  background: var(--background-primary, #1e1f24); color: inherit; }
.refract-updates a { color: var(--text-link, #8a87ff); }
.refract-nagbar { --refract-nagbar-bg: var(--brand-primary, #4641d9); position: relative; display: flex; align-items: center;
  justify-content: center; flex-shrink: 0; min-height: 2.25rem; padding: 0.25rem 2.5rem 0.25rem 0.5rem;
  background: var(--refract-nagbar-bg); color: var(--text-on-brand-primary, #fff);
  font: 600 0.875rem/1.25 var(--font-sans, system-ui, sans-serif); -webkit-app-region: drag; }
.refract-nagbar-warning { --refract-nagbar-bg: var(--status-warning, #f0b232); color: #1a1b1e; }
.refract-nagbar-warning .refract-nagbar-button:not(.refract-nagbar-button-quiet) { background: #1a1b1e; }
.refract-nagbar-content { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.5rem 0.75rem; }
.refract-nagbar-message { margin: 0; text-align: center; }
.refract-nagbar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; flex-shrink: 0; }
.refract-nagbar-button { height: 1.625rem; padding: 0.1875rem 0.75rem; border: 0; border-radius: 0.375rem; cursor: pointer;
  font: 600 0.75rem/1rem var(--font-sans, system-ui, sans-serif); background: var(--button-inverted-fill, #fff);
  color: var(--refract-nagbar-bg); -webkit-app-region: no-drag; transition: opacity 0.12s ease; }
.refract-nagbar-button:hover:not(:disabled) { opacity: 0.9; }
.refract-nagbar-button:disabled { opacity: 0.6; cursor: default; }
.refract-nagbar-button-quiet { background: transparent; color: inherit; box-shadow: inset 0 0 0 1px color-mix(in srgb, currentcolor 70%, transparent); }
.refract-nagbar-button:focus-visible, .refract-nagbar-dismiss:focus-visible { outline: 2px solid currentcolor; outline-offset: 2px; }
.refract-nagbar-dismiss { position: absolute; top: 50%; right: 0.5rem; transform: translateY(-50%); padding: 0.25rem;
  border: 0; background: transparent; color: inherit; font-size: 0.875rem; line-height: 1; cursor: pointer; -webkit-app-region: no-drag; }
.refract-notes-backdrop, .refract-top-backdrop { z-index: 2147483001; }
.refract-dialog-body { overflow-wrap: anywhere; }
.refract-notes { overflow-wrap: anywhere; }
.refract-notes h3 { margin: 16px 0 6px; font-size: 16px; }
.refract-notes h4 { margin: 12px 0 4px; font-size: 14px; }
.refract-notes p { margin: 0 0 8px; }
.refract-notes ul { margin: 0 0 8px; padding-left: 20px; }
.refract-notes li { margin: 2px 0; }
.refract-notes code { padding: 1px 4px; border-radius: 4px; background: var(--background-secondary, #2b2d33); font-size: 0.9em; }
.refract-notes a { color: var(--text-link, #8a87ff); }
.refract-link-button { display: inline-flex; align-items: center; text-decoration: none; }`;

export function ensureStyle(): void {
	if (document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = CSS;
	document.head.append(style);
}

export function element<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	props: Partial<HTMLElementTagNameMap[K]> = {},
	...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
	const node = Object.assign(document.createElement(tag), props);
	node.append(...children);
	return node;
}

