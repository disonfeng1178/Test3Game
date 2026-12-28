// 紧凑列出 prefab 中带文字/按钮的节点: node tools/prefab_list.mjs Name [最短路径过滤]
import fs from 'node:fs';
const code = fs.readFileSync(new URL('../ui-prefabs.js', import.meta.url), 'utf8');
const window = {}; new Function('window', code)(window);
const [name, filter] = process.argv.slice(2);
const def = window.ORIG_PREFABS[name], F = window.ORIG_FRAMES;
if (!def) { console.log('no prefab', name); process.exit(1); }
for (const n of def.nodes) {
  const rel = n.path.replace(name + '/', '').replace(name, '(root)');
  if (filter && !rel.includes(filter)) continue;
  const lab = n.comps.filter(c => c.t === 'label' || c.t === 'rich').map(c => JSON.stringify(c.text).slice(0, 30)).join('|');
  const btn = n.comps.some(c => c.t === 'button') ? 'BTN' : '';
  const spr = n.comps.filter(c => c.t === 'sprite').map(c => F[c.frame] ? F[c.frame].name : '').filter(Boolean).join(',');
  const hid = n.act ? '' : '(hid)';
  if (lab || btn) console.log(`${rel}${hid} [${Math.round(n.w)}x${Math.round(n.h)}@${Math.round(n.x)},${Math.round(n.y)}] ${btn} ${spr ? 'spr:'+spr+' ' : ''}${lab}`);
}
