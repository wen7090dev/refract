import type { Plugin } from '../types.ts';
import noReplyPing from './noReplyPing.ts';

export const builtinPlugins: readonly Plugin[] = [noReplyPing as Plugin];
