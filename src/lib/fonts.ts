import { Barlow_Condensed } from 'next/font/google';

/** The display face of the agent cards. Put `barlow.variable` on an ancestor of anything that draws one. */
export const barlow = Barlow_Condensed({ weight: '800', style: ['normal', 'italic'], subsets: ['latin'], variable: '--font-barlow' });
