import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// "Drops": anything you want to post at the moment: a survey, an announcement, a download, a link.
// Add a Markdown file in src/content/drops/ and push. See README → "Posting a drop".
const drops = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/drops' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    type: z.enum(['survey', 'news', 'download', 'link', 'art']).default('news'),
    /** a button link (survey form, download, etc.) */
    link: z.string().url().optional(),
    linkLabel: z.string().optional(),
    /** an embeddable form (e.g. https://tally.so/embed/xxxx). Shown in an iframe. */
    embed: z.string().url().optional(),
    embedHeight: z.number().default(420),
    /** hide automatically after this date */
    expires: z.coerce.date().optional(),
    pinned: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { drops };
