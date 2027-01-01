import { findAndReplace } from 'mdast-util-find-and-replace';
import remarkGfm from 'remark-gfm';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';

// CommonMark leaves **...(...)** literal when a Korean particle follows the closing marks.
function koreanStrong() {
  return tree => findAndReplace(tree, [
    /\*\*([^*\n]+\))\*\*(?=[가-힣])/g,
    (_, value) => ({ type: 'strong', children: [{ type: 'text', value }] }),
  ]);
}

// https://astro.build/config
export default defineConfig({
  site: 'https://www.megamomo.co.kr',
  trailingSlash: 'never',
  i18n: {
    defaultLocale: 'ko',
    locales: ['ko', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  integrations: [
    sitemap({
      filter: (page) => { const p = new URL(page).pathname; return p === '/' || p === '/about' || p === '/editorial-guidelines' || /^\/(blog|category)\/[^/]+\/?$/.test(p); },
    }),
    mdx(),
  ],
  markdown: {
    // A single tilde denotes a range in Korean. Keep double-tilde strikethrough.
    gfm: false,
    remarkPlugins: [[remarkGfm, { singleTilde: false }], koreanStrong],
    shikiConfig: {
      theme: 'github-dark',
    },
  },
  prefetch: true,
});
