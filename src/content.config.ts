import { defineCollection, reference } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

const categories = defineCollection({
	loader: file('src/content/categories.json'),
	schema: z.object({
		id: z.string(),
		title: z.string(),
		description: z.string(),
	}),
});

const sounds = defineCollection({
	loader: file('src/content/sounds.json'),
	schema: z.object({
		id: z.string(),
		title: z.string(),
		description: z.string(),
		category: reference('categories'),
		tags: z.array(z.string()),
		durationSeconds: z.number(),
		format: z.enum(['wav', 'mp3']),
		fileSizeBytes: z.number(),
		audioUrl: z.string(),
		license: z.enum(['placeholder', 'cc0', 'original', 'royalty-free']),
		attribution: z.string().optional(),
		synthesizedReason: z.string().optional(),
		dateAdded: z.coerce.date(),
		featured: z.boolean().default(false),
		isPlaceholder: z.boolean().default(false),
	}),
});

export const collections = { categories, sounds };
