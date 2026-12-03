import { definePlugin } from '../packages/core/src/plugins/types.ts';

// Parameters that only exist to track who clicked where.
const ANYWHERE = [
	/^utm_/,
	/^(fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|igsh|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|vero_id|oly_anon_id|oly_enc_id|rb_clickid|s_cid|wickedid|__s)$/,
];
// Parameters that are tracking only on some sites (elsewhere "si" or "t" can mean something).
const PER_SITE: ReadonlyArray<[RegExp, RegExp]> = [
	[/(^|\.)(youtube\.com|youtu\.be|music\.youtube\.com)$/, /^(si|feature|pp)$/],
	[/(^|\.)(spotify\.com|spotify\.link)$/, /^(si|context|nd|_branch_match_id)$/],
	[/(^|\.)(twitter\.com|x\.com)$/, /^(s|t|ref_src|ref_url)$/],
	[/(^|\.)instagram\.com$/, /^(igshid|igsh|img_index)$/],
	[/(^|\.)tiktok\.com$/, /^(is_from_webapp|sender_device|_r|_t|share_app_id|share_link_id|tt_from|u_code|timestamp|user_id|sec_user_id)$/],
	[/(^|\.)reddit\.com$/, /^(share_id|utm_name|rdt)$/],
	[/(^|\.)amazon\.[a-z.]+$/, /^(ref|ref_|pf_rd_[a-z]+|pd_rd_[a-z]+|content-id|psc|qid|sr|crid|sprefix|_encoding|linkCode|linkId)$/],
	[/(^|\.)linkedin\.com$/, /^(trk|trkInfo|lipi|trackingId|refId)$/],
];

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/g;

function cleanUrl(raw: string): string {
	// Keep closing punctuation that belongs to the sentence, not to the link.
	const trailing = /[)\].,!?;:]+$/.exec(raw)?.[0] ?? '';
	const candidate = trailing ? raw.slice(0, -trailing.length) : raw;
	let url: URL;
	try {
		url = new URL(candidate);
	} catch {
		return raw;
	}
	const host = url.hostname.toLowerCase();
	const siteRules = PER_SITE.filter(([site]) => site.test(host)).map(([, params]) => params);
	const doomed = [...url.searchParams.keys()].filter((key) => ANYWHERE.some((rule) => rule.test(key)) || siteRules.some((rule) => rule.test(key)));
	if (doomed.length === 0) return raw;
	for (const key of doomed) url.searchParams.delete(key);
	return `${url.toString().replace(/\?$/, '')}${trailing}`;
}

/** Removes tracking parameters from every link, leaving code blocks and inline code alone. */
export function cleanText(text: string): string {
	return text
		.split(/(```[\s\S]*?```|`[^`\n]*`)/)
		.map((part, index) => (index % 2 === 1 ? part : part.replace(URL_PATTERN, cleanUrl)))
		.join('');
}

let active = false;

export default definePlugin({
	id: 'clear-urls',
	name: 'ClearURLs',
	description: 'Removes tracking parameters (utm_*, fbclid, si=…) from links in the messages you send or edit.',
	authors: ['Refract contributors'],
	version: '1.0.0',
	patches: [
		{
			find: 'consumeLocalSendReservation',
			module: 'fluxer_app/src/features/messaging/commands/MessageCommands.tsx',
			replacement: [
				{
					match: /(async function \i\(\i,(\i)\)\{)(let \i=\i\.default\.currentAccountKey;if\(!\i\.\i\.consumeLocalSendReservation)/,
					replace: '$1$2=$self.cleanMessage($2);$3',
				},
				{
					match: /(body:\(0,\i\.\i\)\(\{content:)(\i)(,flags:)/,
					replace: '$1$self.clean($2)$3',
				},
			],
		},
	],

	clean(content: unknown): unknown {
		return active && typeof content === 'string' ? cleanText(content) : content;
	},

	cleanMessage<T>(message: T): T {
		if (!active || message === null || typeof message !== 'object') return message;
		const content = (message as { content?: unknown }).content;
		return typeof content === 'string' ? { ...message, content: cleanText(content) } : message;
	},

	start() {
		active = true;
	},

	stop() {
		active = false;
	},
});
