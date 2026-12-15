import { getCollection } from 'astro:content';

export function getPublishedPosts() {
  return getCollection('blog', ({ data }) => data.status === 'published');
}

export async function getPublishedPaths() {
  const posts = await getPublishedPosts();
  return new Set(posts.map(({ slug }) => `/blog/${slug}`));
}

// Filter before serialization so unpublished URLs never reach the browser.
export async function getPublishedGuides(links: Record<string, string>) {
  const paths = await getPublishedPaths();
  return Object.fromEntries(Object.entries(links).filter(([, url]) => paths.has(url)));
}
