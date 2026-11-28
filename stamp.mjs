// Adds a content hash to the script links in public/index.html (js/tour.js?v=abc123)
// so phones always load the newest code right after a deploy instead of a cached copy.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const h = f => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10);
const page = 'public/index.html';
let html = readFileSync(page, 'utf8');
for (const name of ['tour.js', 'plan.js']) {
  const v = h(`public/js/${name}`);
  html = html.replace(new RegExp(`js/${name.replace('.', '\\.')}(\\?v=[0-9a-f]+)?`, 'g'), `js/${name}?v=${v}`);
}
writeFileSync(page, html);
console.log('stamped', page);
