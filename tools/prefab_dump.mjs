// 打印 prefab 节点树（调试用）: node tools/prefab_dump.mjs <Name> [maxDepth|path]
import fs from 'node:fs';
const code = fs.readFileSync(new URL('../ui-prefabs.js', import.meta.url), 'utf8');
const window = {}; new Function('window', code)(window);
const [name, depthArg, pathArg] = process.argv.slice(2);
const def = window.ORIG_PREFABS[name], F = window.ORIG_FRAMES;
if (!def) { console.log('no prefab', name, Object.keys(window.ORIG_PREFABS).join(',')); process.exit(1); }
const nodes = def.nodes;
const maxD = Number(depthArg || 99);
function txt(id) {
  const n = nodes[id];
  const comps = n.comps.map(c => c.t[0]).join('');
  const lab = n.comps.filter(c => c.t === 'label' || c.t === 'rich').map(c => JSON.stringify(c.text).slice(0, 46)).join(',');
  const spr = n.comps.filter(c => c.t === 'sprite').map(c => { const f = F[c.frame]; return (f ? f.name : '??') + (c.type === 1 ? '(9)' : ''); }).join(',');
  return `#${id} ${n.name} [${Math.round(n.x)},${Math.round(n.y)} ${Math.round(n.w)}x${Math.round(n.h)} a${n.ax},${n.ay}${n.act ? '' : ' HIDDEN'}] ${comps} ${spr} ${lab}`;
}
function pr(id, d) {
  if (d > maxD) return;
  console.log('  '.repeat(d) + txt(id));
  if (nodes[id].kids.length) for (const k of nodes[id].kids) pr(k, d + 1);
}
const start = pathArg ? nodes.find(n => n.path === name + '/' + pathArg || n.path === pathArg) : nodes[0];
if (!start) { console.log('path not found'); process.exit(1); }
pr(start.i, 0);
