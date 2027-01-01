import rss from '@astrojs/rss';
import { getPublishedPosts } from '../lib/blog';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async (context) => {
  const blog = await getPublishedPosts();
  const koPosts = blog.filter(
    (post) =>
      !post.slug.startsWith('en-') &&
      !post.slug.startsWith('korea-') &&
      !post.slug.startsWith('open-korea-') &&
      !post.slug.startsWith('best-korea-') &&
      !post.slug.includes('-expats') &&
      !post.slug.includes('-foreigners')
  );

  return rss({
    title: '메가머니모멘텀(MegaMoneyMomentum) | 금융·세무·정책 나침반',
    description: '연말정산, 절세계좌와 연금, 주택대출과 전세보증을 국세청·재정경제부·금융감독원 자료와 법령을 바탕으로 설명합니다.',
    site: context.site?.toString() || 'https://www.megamomo.co.kr',
    trailingSlash: false,
    items: koPosts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/blog/${post.slug}`,
      categories: [post.data.categoryName],
    })),
    customData: `<language>ko-KR</language>`,
  });
};
