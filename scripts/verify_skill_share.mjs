import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_SHARE_URL = 'https://gemini.google.com/customize/skills/d/1Thcg9oDOAMZp59oLLB5-q8fKVDT5A5Lj?usp=sharing';

const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const js = readFileSync(resolve(root, 'static/js/gemini-skill.js'), 'utf8');
const llms = readFileSync(resolve(root, 'public/llms.txt'), 'utf8');
const readme = readFileSync(resolve(root, 'README.md'), 'utf8');

const errors = [];
const check = (cond, msg) => { if (!cond) errors.push(msg); };

check(html.includes(EXPECTED_SHARE_URL), 'index.html 缺少精確的分享超連結');
check(js.includes(EXPECTED_SHARE_URL), 'static/js/gemini-skill.js 缺少精確的分享超連結');
check(llms.includes(EXPECTED_SHARE_URL), 'public/llms.txt 缺少精確的分享超連結');
check(readme.includes(EXPECTED_SHARE_URL), 'README.md 缺少精確的分享超連結');

const forbidden = [
  /download\s*=\s*["'][^"']*SKILL\.md/i,
  /download\s*=\s*["'][^"']*\.zip/i,
  /下載備課技能包/,
  /技能包下載網站/,
  /下載\s*Gemini\s*技能檔/,
  /建立\s*[▾→]\s*上傳/,
  /新明/,
];
for (const pattern of forbidden) {
  check(!pattern.test(html), `index.html 出現禁用舊流程或錯字：${pattern}`);
  check(!pattern.test(js), `gemini-skill.js 出現禁用寫法或錯字：${pattern}`);
  check(!pattern.test(llms), `public/llms.txt 出現禁用文案或錯字：${pattern}`);
}
check(!/window\.open\s*\(/.test(js), 'gemini-skill.js 不可使用 window.open');
check(/id="skill-quota-tip"/.test(html), 'index.html 必須保留 #skill-quota-tip 以相容 script.js');
check(/data-copy-skill-link/.test(html), 'index.html 缺少複製分享連結按鈕');
check(/https:\/\/cagoooo\.github\.io\/Akai\//.test(html), 'index.html 頁尾缺少阿凱老師專區連結');
check(/桃園市龍潭區石門國民小學/.test(html), 'index.html 缺少正確校名');

if (errors.length) {
  console.error('❌ prepare 回歸驗證失敗：\n' + errors.map(e => ` - ${e}`).join('\n'));
  process.exit(1);
}
console.log('✅ prepare 回歸驗證全部通過');
