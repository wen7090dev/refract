import { app } from 'electron';
import { join } from 'node:path';
import { log } from './log.ts';

const preloadPath = join(__dirname, 'preload.js');
log('main', `loaded in Electron ${process.versions.electron}`);

app.on('session-created', (session) => {
	try {
		const id = session.registerPreloadScript({ type: 'frame', id: 'refract', filePath: preloadPath });
		log('main', `preload registered on a session (${id})`);
	} catch (error) {
		log('main', 'could not register the preload script', error);
	}
});
