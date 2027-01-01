import { defineCollection, z } from 'astro:content';

const blogCollection = defineCollection({
  type: 'content',
  schema: z.object({
    status: z.enum(['published', 'hold']).default('published'),
    title: z.string(),
    description: z.string(),
    cardDescription: z.string().optional(),
    pubDate: z.coerce.date().optional(),
    updatedDate: z.coerce.date().optional(),
    category: z.enum(['tax', 'wealth', 'subsidy', 'credit', 'economy', 'stocks', 'expats']),
    categoryName: z.string(),
    tags: z.array(z.string()).default([]),
    officialSources: z.array(
      z.object({
        name: z.string(),
        url: z.string(),
      })
    ).optional(),
    featured: z.boolean().default(false),
    readingTime: z.string().default('5분'),
    heroImage: z.string().optional(),
  }).refine(data => data.pubDate || data.updatedDate, {
    message: 'Provide a publication date or a verified update date.',
  }),
});

export const collections = {
  blog: blogCollection,
};
