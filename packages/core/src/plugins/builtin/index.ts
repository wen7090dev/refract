import type { Plugin } from '../types.ts';
import memberCount from './memberCount.ts';
import noReplyPing from './noReplyPing.ts';
import silentTyping from './silentTyping.ts';

export const builtinPlugins: readonly Plugin[] = [memberCount as Plugin, noReplyPing as Plugin, silentTyping as Plugin];
