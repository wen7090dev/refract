import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { pluginName, repoTemplate, standaloneTemplate, testTemplate } from '../new-plugin.ts';

describe('new-plugin', () => {
	it('names the plugin after its id', () => {
		expect(pluginName('quick-react')).toBe('QuickReact');
		expect(pluginName('a2-b')).toBe('A2B');
	});

	it('writes a standalone file that registers a valid plugin', () => {
		const registered: Array<{ id: string; name: string; start: unknown }> = [];
		runInNewContext(standaloneTemplate('quick-react', 'QuickReact'), {
			Refract: { definePlugin: (plugin: unknown) => plugin, plugins: { register: (plugin: (typeof registered)[number]) => registered.push(plugin) } },
		});
		expect(registered).toHaveLength(1);
		expect(registered[0]).toMatchObject({ id: 'quick-react', name: 'QuickReact' });
		expect(typeof registered[0]?.start).toBe('function');
	});

	it('writes a repository plugin and a test that imports it', () => {
		expect(repoTemplate('quick-react', 'QuickReact')).toContain("id: 'quick-react'");
		expect(testTemplate('quick-react', 'QuickReact')).toContain("from '../quick-react.ts'");
	});
});
