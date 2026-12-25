import { createHash } from 'node:crypto';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// 위키독스 API의 책 응답을 앱이 읽는 형식으로 바꾼다.
// 비공개 페이지와 그 하위 페이지는 배포본에 절대 들어가지 않도록 여기서 제외한다.
export function toAppBook(apiBook) {
  const pages = [];
  const visit = (nodes, depth) => {
    const ordered = [...(nodes ?? [])].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    for (const node of ordered) {
      if (node.open_yn !== 'Y') continue;
      pages.push({ id: node.id, title: node.subject, depth, content: node.content ?? '' });
      visit(node.children, depth + 1);
    }
  };
  visit(apiBook.pages, 0);
  return { id: apiBook.id, title: apiBook.subject, pages };
}

// 공개된 책을 모두 모은다. 설정에 없는 새 책은 목록 맨 앞에 둔다.
export async function collectLibrary(getJson, config, log = () => {}) {
  const listed = [];
  for (let page = 1, more = true; more; page += 1) {
    const result = await getJson(`books/?page=${page}&page_size=100`);
    listed.push(...result.items);
    more = result.has_next;
  }
  const order = new Map(config.covers.map((item, index) => [item.id, index]));
  const open = listed
    .filter((item) => item.open_yn === 'Y' && !config.exclude.includes(item.id))
    .sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1) || b.id - a.id);

  const books = [];
  const files = new Map();
  for (const item of open) {
    const book = toAppBook(await getJson(`books/${item.id}/`));
    if (!book.pages.length) {
      log(`건너뜀(공개된 페이지 없음): ${item.subject}`);
      continue;
    }
    const cover = config.covers[order.get(item.id)]?.cover ?? null;
    const text = JSON.stringify(book);
    files.set(`${book.id}.json`, text);
    books.push({ id: book.id, title: book.title, cover, hash: sha256(text) });
    log(`${book.title}: ${book.pages.length}쪽${cover ? '' : ' (새 책, 표지 없음)'}`);
  }
  if (!books.length) throw new Error('공개된 책을 하나도 찾지 못했습니다.');
  return { books, files };
}
