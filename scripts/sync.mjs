// 저자의 API 토큰으로 공개된 책을 모두 가져와 저장한다. 사용법: node sync.mjs <저장할 폴더>
// 토큰은 이 스크립트에서만 쓰이고 결과 파일에는 들어가지 않는다.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { collectLibrary } from './content.mjs';

const token = process.env.WIKIDOCS_TOKEN;
if (!token) {
  console.error('WIKIDOCS_TOKEN이 없습니다. 위키독스 계정설정 > API 토큰에서 확인하세요.');
  process.exit(1);
}

const outDir = path.resolve(process.argv[2]);
const config = JSON.parse(await readFile(new URL('../config/books.json', import.meta.url), 'utf8'));

async function getJson(resource) {
  await wait(1000);
  const res = await fetch(`https://wikidocs.net/napi/${resource}`, {
    headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`${resource}: 위키독스 응답 ${res.status}`);
  return res.json();
}

const { books, files } = await collectLibrary(getJson, config, console.log);

await mkdir(outDir, { recursive: true });
const indexPath = path.join(outDir, 'index.json');
const previous = await readFile(indexPath, 'utf8').then(JSON.parse, () => null);
if (JSON.stringify(previous?.books) === JSON.stringify(books)) {
  console.log('바뀐 내용이 없습니다.');
} else {
  for (const name of await readdir(outDir)) {
    if (/^\d+\.json$/.test(name) && !files.has(name)) await rm(path.join(outDir, name));
  }
  for (const [name, text] of files) await writeFile(path.join(outDir, name), text);
  await writeFile(indexPath, `${JSON.stringify({ updatedAt: new Date().toISOString(), books }, null, 1)}\n`);
  console.log(`책 ${books.length}권을 저장했습니다.`);
}
