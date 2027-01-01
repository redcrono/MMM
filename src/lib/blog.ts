import { getCollection, type CollectionEntry } from 'astro:content';

export const categories = [
  {
    slug: 'tax',
    name: '세금·연말정산',
    desc: '연말정산, 종합소득세, 양도·증여세, 공동명의 종부세',
    color: 'var(--primary)',
    bg: 'var(--primary-light)',
    iconPath: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8',
  },
  {
    slug: 'wealth',
    name: '절세계좌·연금',
    desc: '중개형 ISA, IRP, 연금저축펀드, 개인투자용 국채, 퇴직연금',
    color: 'var(--accent-purple)',
    bg: 'var(--accent-purple-light)',
    iconPath: 'M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6',
  },
  {
    slug: 'credit',
    name: '집·대출·전세',
    desc: '주택대출 금리와 DSR, 청약통장, 전세보증금 반환보증, 주택연금',
    color: 'var(--secondary)',
    bg: 'var(--secondary-light)',
    iconPath: 'M1 4h22v16H1z M1 10h22',
  },
];

function sortTime({ data }: CollectionEntry<'blog'>) {
  // The collection schema requires at least one date.
  return (data.pubDate ?? data.updatedDate)!.getTime();
}

export async function getPublishedPosts() {
  const posts = await getCollection('blog', ({ data }) => data.status === 'published');
  return posts.sort((a, b) => sortTime(b) - sortTime(a));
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
