// A Refract plugin as a single file. Copy it into the plugins folder
// (User settings > Refract > Plugins > Open plugins folder), then reload Fluxer.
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
