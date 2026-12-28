// 把原版 Cocos prefab（APK 中 assets/res/import 的导入 JSON）导出为网页可渲染的归一化 UI 数据。
// 用法: node tools/prefab_export.mjs --res <extracted/assets/res 目录> --settings <_CCSettings.json> --out <输出目录> [--names VHall,WLinggen,...] [--art <art 输出目录>]
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true;
}
const RES = args.res || '/private/var/folders/v8/yvq33s0d06n39ckpf4qcdkhw0000gn/T/opencode/ca-game/apk/extracted/assets/res';
const SETTINGS = args.settings || '/private/var/folders/v8/yvq33s0d06n39ckpf4qcdkhw0000gn/T/opencode/ca-game/settings.json';
const OUT = args.out || '/Users/dison/Test4';
const ONLY = args.names ? String(args.names).split(',') : null;

const S = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
const uuidList = S.uuids;
const rawAssets = S.rawAssets.assets; // index(string) -> [path, type, ...]
const packs = S.packedAssets; // packName -> [uuid indices]

function pngSize(file) {
  try {
    const b = fs.readFileSync(file);
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  } catch (e) { return null; }
}
// 纹理名 -> 相对 art 的路径
const TEX_DIRS = ['ui', 'icon', 'devil', 'differ'];
const texFiles = {};
for (const d of TEX_DIRS) {
  const dir = path.join(RES, 'raw-assets/resources/textures', d);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.png')) texFiles[path.basename(f, '.png')] = d + '/' + f;
}

// uuid -> spriteFrame content / prefab
const frames = {}; // uuid -> {name, texture, rect, offset, originalSize, capInsets}
const prefabs = {}; // name -> {uuid, sub}
for (const pack of Object.keys(packs)) {
  const idxs = packs[pack];
  const file = path.join(RES, 'import', pack.slice(0, 2), pack + '.json');
  if (!fs.existsSync(file)) continue;
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { continue; }
  if (!Array.isArray(j)) continue;
  // 顶层按序展开：SpriteFrame 对象与嵌套数组（prefab）各占 packedAssets 的一项
  let k = 0;
  for (const item of j) {
    if (Array.isArray(item)) {
      if (item[0] && item[0].__type__ === 'cc.Prefab' && k < idxs.length) {
        prefabs[item[0]._name] = { uuid: uuidList[idxs[k]], sub: item, pack };
      }
      k++;
    } else {
      if (item && item.__type__ === 'cc.SpriteFrame' && k < idxs.length) {
        const c = item.content;
        frames[uuidList[idxs[k]]] = { name: c.name, texture: c.texture, rect: c.rect, offset: c.offset || [0, 0], originalSize: c.originalSize, capInsets: c.capInsets || null, rotated: !!c.rotated };
      }
      k++;
    }
  }
}
console.error(`frames mapped: ${Object.keys(frames).length}, prefabs mapped: ${Object.keys(prefabs).length}`);

function normComp(c) {
  switch (c.__type__) {
    case 'cc.Sprite': {
      const ref = c._spriteFrame && c._spriteFrame.__uuid__;
      return { t: 'sprite', frame: ref || null, sizeMode: c._sizeMode, type: c._type || 0, fillType: c._fillType, fillRange: c._fillRange, fillStart: c._fillStart, trim: c._isTrimmedMode !== false, color: c._color ? [c._color.r, c._color.g, c._color.b] : null };
    }
    case 'cc.Label':
      return { t: 'label', text: c._N$string ?? c._string ?? '', size: c._fontSize, lineHeight: c._lineHeight, align: c._N$horizontalAlign ?? c._horizontalAlign, valign: c._N$verticalAlign ?? c._verticalAlign, overflow: c._N$overflow ?? c._overflow, wrap: c._N$enableWrapText ?? c._enableWrapText, color: c._color ? [c._color.r, c._color.g, c._color.b] : null, bold: c._N$isBold, italic: c._N$isItalic, font: c._N$file ? (c._N$file.__uuid__ || true) : null };
    case 'cc.RichText':
      return { t: 'rich', text: c._N$string ?? '', size: c._N$fontSize, lineHeight: c._N$lineHeight, align: c._N$horizontalAlign, maxWidth: c._N$maxWidth, color: c._color ? [c._color.r, c._color.g, c._color.b] : null };
    case 'cc.Button':
      return { t: 'button', transition: c._N$transition, target: c._N$target && c._N$target.__id__ };
    case 'cc.Layout':
      return { t: 'layout', type: c._N$layoutType, resize: c._resize, padT: c._N$paddingTop, padB: c._N$paddingBottom, padL: c._N$paddingLeft, padR: c._N$paddingRight, spX: c._N$spacingX, spY: c._N$spacingY, cell: c._N$cellSize };
    case 'cc.Mask': return { t: 'mask', maskType: c._N$type };
    case 'cc.Toggle': return { t: 'toggle', isChecked: c._N$isChecked, target: c._N$checkMark && c._N$checkMark.__id__ };
    case 'cc.ToggleContainer': return { t: 'toggleContainer' };
    case 'cc.Widget': return { t: 'widget', alignFlags: c._alignFlags, top: c._top, bottom: c._bottom, left: c._left, right: c._right };
    case 'cc.ScrollView': return { t: 'scrollview', horizontal: c.horizontal ?? c._horizontal, vertical: c.vertical ?? c._vertical };
    case 'cc.EditBox': return { t: 'editbox', placeholder: c._placeholder, maxLength: c._maxLength };
    case 'cc.Slider': return { t: 'slider' };
    case 'cc.BlockInputEvents': return { t: 'blockInput' };
    case 'cc.LabelOutline': return { t: 'outline', color: c._color ? [c._color.r, c._color.g, c._color.b] : null, width: c._width };
    case 'cc.Animation': return { t: 'animation' };
    default: return null; // 自定义脚本组件等忽略
  }
}

function exportPrefab(name) {
  const p = prefabs[name];
  if (!p) return null;
  const sub = p.sub;
  const isNode = (x) => x && x.__type__ === 'cc.Node';
  const nodes = [];
  const idToIdx = new Map();
  // 先按 __id__ 收集真实节点对象（跳过 cc.Prefab 本身）
  for (let i = 0; i < sub.length; i++) if (isNode(sub[i])) idToIdx.set(i, nodes.length);
  function conv(obj, id) {
    // 该构建格式省略“零值”子字段：Vec2/Size/Color 内缺失字段 = 0（Color 的 a 缺失 = 255）；节点级属性缺失 = 类默认值（缩放 1、不透明度 255、激活 true）
    const px = obj._position ? (obj._position.x ?? 0) : 0, py = obj._position ? (obj._position.y ?? 0) : 0;
    const ap = obj._anchorPoint; // 整个字段缺失 = (0.5, 0.5)；存在时缺失分量 = 0
    const ax = ap ? (ap.x ?? 0) : 0.5, ay = ap ? (ap.y ?? 0) : 0.5;
    const c = obj._color;
    const col = c ? [c.r ?? 0, c.g ?? 0, c.b ?? 0, c.a ?? 255] : [255, 255, 255, 255];
    const n = {
      i: nodes.length, name: obj._name || '',
      x: px, y: py,
      w: obj._contentSize ? (obj._contentSize.width ?? 0) : 0, h: obj._contentSize ? (obj._contentSize.height ?? 0) : 0,
      ax, ay,
      sx: obj._scaleX !== undefined ? obj._scaleX : 1, sy: obj._scaleY !== undefined ? obj._scaleY : 1,
      rot: obj._rotationX || 0, op: obj._opacity !== undefined ? obj._opacity : 255,
      col,
      act: obj._active !== false,
      comps: [], kids: []
    };
    nodes.push(n);
    const myIdx = n.i;
    for (const c of obj._components || []) { const nc = normComp(c); if (nc) n.comps.push(nc); }
    for (const ch of obj._children || []) {
      const cid = ch.__id__;
      const cobj = sub[cid];
      if (!isNode(cobj)) continue;
      const child = conv(cobj, cid);
      nodes[myIdx].kids.push(child.i);
    }
    return n;
  }
  // 根节点：sub[1]
  const root = conv(sub[1], 1);
  // 路径
  (function setPath(idx, prefix) {
    const n = nodes[idx];
    n.path = prefix ? prefix + '/' + n.name : n.name;
    n.kids.forEach((k) => setPath(k, n.path));
  })(0, '');
  return { name, uuid: p.uuid, rootSize: { w: root.w, h: root.h }, nodes };
}

const out = {};
const names = ONLY || Object.keys(prefabs);
for (const name of names) {
  const pf = exportPrefab(name);
  if (pf) out[name] = pf; else console.error('MISSING prefab', name);
}
// 用到的 spriteFrame 整理
const used = {};
const missingFrames = new Set();
for (const name in out) for (const n of out[name].nodes) for (const c of n.comps) if (c.t === 'sprite' && c.frame) {
  if (frames[c.frame]) used[c.frame] = frames[c.frame]; else missingFrames.add(c.frame);
}
if (missingFrames.size) console.error('missing frames:', [...missingFrames].slice(0, 10), missingFrames.size);
// 校验 png 存在 & 尺寸
let noPng = [];
for (const u in used) {
  const f = used[u]; let rel = texFiles[f.name];
  if (!rel) {
    const internal = path.join(RES, 'raw-internal/image', f.name + '.png');
    if (fs.existsSync(internal)) { rel = 'internal/' + f.name + '.png'; f.internal = true; }
  }
  if (!rel) { noPng.push(f.name); continue; }
  const sz = f.internal ? pngSize(path.join(RES, 'raw-internal/image', f.name + '.png')) : pngSize(path.join(RES, 'raw-assets/resources/textures', rel));
  f.png = rel; f.pngSize = sz;
}
if (noPng.length) console.error('frames without png:', [...new Set(noPng)]);
fs.mkdirSync(OUT, { recursive: true });
const outFile = path.join(OUT, 'ui-prefabs.js');
fs.writeFileSync(outFile, '/* 由 tools/prefab_export.mjs 生成：原版 Cocos Creator prefab 布局 + SpriteFrame 信息 */\nwindow.ORIG_FRAMES = ' + JSON.stringify(used) + ';\nwindow.ORIG_PREFABS = ' + JSON.stringify(out) + ';\n');
console.error('wrote', outFile, (fs.statSync(outFile).size / 1024).toFixed(0) + 'KB', 'prefabs:', Object.keys(out).length, 'frames:', Object.keys(used).length);

if (args.art) {
  // 复制用到的 png 到 art 目录（保留 ui/icon/devil/differ 子目录）
  for (const d of TEX_DIRS) {
    const src = path.join(RES, 'raw-assets/resources/textures', d);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.join(args.art, d), { recursive: true });
    for (const f of fs.readdirSync(src)) if (f.endsWith('.png')) fs.copyFileSync(path.join(src, f), path.join(args.art, d, f));
  }
  const internalDir = path.join(RES, 'raw-internal/image');
  if (fs.existsSync(internalDir)) {
    fs.mkdirSync(path.join(args.art, 'internal'), { recursive: true });
    for (const f of fs.readdirSync(internalDir)) if (f.endsWith('.png')) fs.copyFileSync(path.join(internalDir, f), path.join(args.art, 'internal', f));
  }
  console.error('copied art to', args.art);
}
