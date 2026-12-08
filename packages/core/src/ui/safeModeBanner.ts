import { createNagbar } from './nagbar.ts';

export function showSafeModeBanner(openSettings: () => void): void {
	const bar = createNagbar('warning');
	bar.message.textContent = 'Refract is in safe mode: Fluxer did not finish starting several times in a row, so plugins are off.';
	bar.actions.append(
		bar.button('Plugin settings', openSettings, false),
		bar.button('Reload with plugins', () => location.reload()),
	);
	bar.dismiss.addEventListener('click', () => bar.hide());
	bar.show();
}
