/* 原版 Cocos prefab → DOM 渲染器（忠实还原原版 750×1334 布局、贴图、九宫格、文本）
 * 依赖 window.ORIG_PREFABS / window.ORIG_FRAMES（tools/prefab_export.mjs 生成）与 art/ 贴图目录。
 */
(function (root) {
  'use strict';
  var F = root.ORIG_FRAMES, P = root.ORIG_PREFABS;
  var STAGE_W = 750, STAGE_H = 1334;
  var HALIGN = ['left', 'center', 'right'];
  var VALIGN = ['flex-start', 'center', 'flex-end'];

  function rgb(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function rgba(c) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (c[3] / 255) + ')'; }
  function esc(s) { return String(s).replace(/[&<>]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]; }); }

  // 原版富文本（<color=#xxxxxx>...</color> 等）→ HTML
  // 入参已是受信任的内部标记（动态文本由调用方 esc），保留原版富文本标签并转成 HTML
  function richToHtml(text) {
    var s = String(text == null ? '' : text);
    s = s.replace(/<color=#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})>/g, function (_, hex) {
      if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      return '<span style="color:#' + hex + '">';
    }).replace(/<\/color>/g, '</span>').replace(/<on[^>]*>/g, '').replace(/<\/on>/g, '').replace(/<br\s*\/?>/g, '<br>');
    return s;
  }

  function frameInfo(uuid) {
    if (!uuid) return null;
    var f = F[uuid];
    if (!f || !f.png) return null;
    return f;
  }

  // 画一个 Sprite 的视觉层（返回 div；不负责节点定位）
  function spriteVisual(comp, node, w, h) {
    var f = frameInfo(comp.frame);
    var d = document.createElement('div');
    d.className = 'og-sprite';
    d.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;';
    if (!f) return d;
    var url = 'art/' + f.png;
    var col = node.col || [255, 255, 255, 255];
    var tinted = col[0] !== 255 || col[1] !== 255 || col[2] !== 255;
    var ps = f.pngSize || { w: f.originalSize[0], h: f.originalSize[1] };
    var rect = f.rect || [0, 0, ps.w, ps.h];
    var orig = f.originalSize || [ps.w, ps.h];
    var isSliced = comp.type === 1 && f.capInsets && f.capInsets.length === 4;
    var fullFrame = Math.abs(ps.w - rect[2]) <= 2 && Math.abs(ps.h - rect[3]) <= 2 && Math.abs(orig[0] - rect[2]) <= 2 && Math.abs(orig[1] - rect[3]) <= 2;

    if (isSliced && fullFrame) {
      // 九宫格：capInsets = [left, top, right, bottom]（cc.SpriteFrame._deserialize）
      var l = f.capInsets[0], t = f.capInsets[1], r = f.capInsets[2], b = f.capInsets[3];
      // 目标尺寸小于边距总和时原版会等比压缩边距
      var sx = (w && l + r > w) ? w / (l + r) : 1;
      var sy = (h && t + b > h) ? h / (t + b) : 1;
      d.style.borderStyle = 'solid';
      d.style.borderColor = 'transparent';
      d.style.borderWidth = (t * sy) + 'px ' + (r * sx) + 'px ' + (b * sy) + 'px ' + (l * sx) + 'px';
      d.style.borderImageSource = 'url(' + url + ')';
      d.style.borderImageSlice = Math.round(t) + ' ' + Math.round(r) + ' ' + Math.round(b) + ' ' + Math.round(l) + ' fill';
      d.style.borderImageWidth = (t * sy) + 'px ' + (r * sx) + 'px ' + (b * sy) + 'px ' + (l * sx) + 'px';
      d.style.borderImageRepeat = 'stretch';
      d.style.boxSizing = 'border-box';
      if (tinted) d.style.filter = 'brightness(0)'; // 极少见，保底
      return d;
    }
    if (fullFrame) {
      if (tinted && !(col[3] === 0)) {
        d.style.backgroundColor = rgb(col);
        d.style.webkitMaskImage = 'url(' + url + ')';
        d.style.maskImage = 'url(' + url + ')';
        d.style.webkitMaskSize = '100% 100%';
        d.style.maskSize = '100% 100%';
        d.style.webkitMaskRepeat = 'no-repeat';
        d.style.maskRepeat = 'no-repeat';
      } else {
        var img = document.createElement('img');
        img.src = url; img.draggable = false;
        img.style.cssText = 'width:100%;height:100%;display:block;object-fit:fill;';
        d.appendChild(img);
      }
      return d;
    }
    // 非整图帧：从原 png 中裁 rect 区域（Cocos rect 原点在左下）
    var sX = orig[0] ? w / orig[0] : 1, sY = orig[1] ? h / orig[1] : 1;
    d.style.backgroundImage = 'url(' + url + ')';
    d.style.backgroundRepeat = 'no-repeat';
    d.style.backgroundSize = (ps.w * sX) + 'px ' + (ps.h * sY) + 'px';
    d.style.backgroundPosition = (-(rect[0] - (orig[0] - rect[2]) / 2 + (f.offset ? f.offset[0] : 0)) * sX) + 'px ' + (-((ps.h - rect[1] - rect[3]) - (orig[1] - rect[3]) / 2 + (f.offset ? f.offset[1] : 0)) * sY) + 'px';
    return d;
  }

  // 原版 cc.Label 默认字号 40（_fontSize: 40），行高缺省约 1.2em
  var DEFAULT_FS = 40;
  function labelVisual(comp, node, w, h) {
    var d = document.createElement('div');
    d.className = 'og-label';
    var col = node.col || [255, 255, 255, 255];
    var align = comp.align | 0, valign = comp.valign | 0;
    var fs = comp.size || DEFAULT_FS, lh = comp.lineHeight || Math.round(fs * 1.2);
    var ov = comp.overflow === undefined ? 0 : comp.overflow; // 0 NONE / 1 CLAMP / 2 SHRINK / 3 RESIZE_HEIGHT
    var st = d.style;
    st.position = 'absolute';
    st.fontSize = fs + 'px';
    st.lineHeight = lh + 'px';
    st.color = rgba(col);
    st.fontFamily = '"PingFang SC","Hiragino Sans GB","Heiti SC","Microsoft YaHei",sans-serif';
    st.fontWeight = comp.bold ? 'bold' : 'normal';
    st.wordBreak = 'break-all';
    st.boxSizing = 'border-box';
    d.dataset.fs = fs; d.dataset.lh = lh; d.dataset.ov = ov;
    var span = document.createElement('span');
    span.innerHTML = esc(comp.text == null ? '' : comp.text).replace(/\n/g, '<br>');
    d.appendChild(span);
    d._textSpan = span;
    if (ov === 0) {
      // NONE：不换行、不裁剪；单行文本以节点盒子为基准按水平/垂直对齐摆放，超出部分自然溢出（Cocos 会自动扩节点，视觉等价）
      st.inset = '0';
      st.display = 'flex';
      st.justifyContent = ['flex-start', 'center', 'flex-end'][align] || 'center';
      st.alignItems = VALIGN[valign] || 'center';
      st.whiteSpace = 'pre';
      st.textAlign = HALIGN[align] || 'center';
      span.style.display = 'block';
    } else if (ov === 1) {
      // CLAMP：在盒内换行，超出裁剪
      st.inset = '0';
      st.overflow = 'hidden';
      st.whiteSpace = 'pre-wrap';
      st.textAlign = HALIGN[align] || 'left';
      span.style.display = 'block';
    } else if (ov === 2) {
      // SHRINK：单行缩小字号以适配盒子（见 fitShrink）
      st.inset = '0';
      st.display = 'flex';
      st.justifyContent = ['flex-start', 'center', 'flex-end'][align] || 'center';
      st.alignItems = VALIGN[valign] || 'center';
      st.overflow = 'hidden';
      st.whiteSpace = 'pre';
      st.textAlign = HALIGN[align] || 'center';
      span.style.display = 'block';
      d.dataset.shrink = '1';
    } else {
      // RESIZE_HEIGHT：在盒宽内换行，高度自适应；按 anchorY 决定向上/向下/居中生长
      st.left = '0px'; st.width = '100%'; st.height = 'auto';
      st.whiteSpace = 'pre-wrap';
      st.textAlign = HALIGN[align] || 'left';
      if (node.ay >= 0.99) st.top = '0px';
      else if (node.ay <= 0.01) st.bottom = '0px';
      else { st.top = '50%'; st.transform = 'translateY(-50%)'; }
      span.style.display = 'block';
    }
    return d;
  }

  function richVisual(comp, node, w, h) {
    var d = document.createElement('div');
    d.className = 'og-richtext';
    var col = node.col || [255, 255, 255, 255];
    var align = comp.align | 0;
    var fs = comp.size || DEFAULT_FS, lh = comp.lineHeight || Math.round(fs * 1.2);
    var st = d.style;
    st.position = 'absolute';
    st.fontSize = fs + 'px'; st.lineHeight = lh + 'px';
    st.color = rgba(col);
    st.fontFamily = '"PingFang SC","Hiragino Sans GB","Heiti SC","Microsoft YaHei",sans-serif';
    st.wordBreak = 'break-all';
    d.dataset.fs = fs; d.dataset.lh = lh;
    var span = document.createElement('span');
    span.innerHTML = richToHtml(comp.text == null ? '' : comp.text);
    d.appendChild(span);
    d._textSpan = span;
    if (comp.maxWidth) {
      // 原版 RichText 设定 maxWidth 时才自动换行；按 maxWidth 定宽，节点比 maxWidth 宽且居中时在节点内居中
      d.dataset.wrap = '1';
      st.width = comp.maxWidth + 'px';
      st.height = 'auto';
      st.whiteSpace = 'pre-wrap';
      st.textAlign = HALIGN[align] || 'left';
      if (node.ay >= 0.99) st.top = '0px';
      else if (node.ay <= 0.01) st.bottom = '0px';
      else { st.top = '50%'; st.transform = 'translateY(-50%)'; }
      if (align === 2) { st.left = 'auto'; st.right = '0px'; }
      else if (align === 1 && node.w > comp.maxWidth + 1) { st.left = '50%'; st.transform = (st.transform ? st.transform + ' ' : '') + 'translateX(-50%)'; }
      else st.left = '0px';
      span.style.display = 'block';
    } else {
      // 未设 maxWidth：不换行，宽度随内容；按水平对齐方式相对节点盒子定位（左对齐贴左缘、居中居中、右对齐贴右缘）
      st.height = 'auto';
      st.whiteSpace = 'pre';
      st.textAlign = HALIGN[align] || 'left';
      if (node.ay >= 0.99) st.top = '0px';
      else if (node.ay <= 0.01) st.bottom = '0px';
      else { st.top = '50%'; st.transform = 'translateY(-50%)'; }
      if (align === 1) { st.left = '50%'; st.transform = (st.transform ? st.transform + ' ' : '') + 'translateX(-50%)'; }
      else if (align === 2) { st.left = 'auto'; st.right = '0px'; }
      else { st.left = '0px'; }
      span.style.display = 'inline-block';
    }
    return d;
  }

  /**
   * 渲染 prefab。返回句柄：
   *  { name, def, stage(内层 750×1334 舞台), el(外层自适应容器), map(path->div), find(p), setText(p, txt), show(p, bool), hideAll(), clone(p) }
   * 路径可用 "a/b/c" 或原版风格的 "a╱b╱c"。
   */
  function render(name, opts) {
    opts = opts || {};
    var def = P[name];
    if (!def) throw new Error('unknown prefab ' + name);
    var outer = document.createElement('div');
    outer.className = 'og-outer';
    outer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;background:' + (opts.opaque ? '#000' : 'transparent') + ';';
    var stage = document.createElement('div');
    stage.className = 'og-stage';
    stage.style.cssText = 'position:absolute;left:0;top:0;width:' + STAGE_W + 'px;height:' + STAGE_H + 'px;overflow:hidden;transform-origin:0 0;pointer-events:none;';
    outer.appendChild(stage);

    var map = {}; // path -> element
    var nodes = def.nodes;
    var rootN = nodes[0];
    // 根节点居中放置
    var rootEl = document.createElement('div');
    rootEl.className = 'og-node og-root';
    rootEl.dataset.path = name;
    rootEl.style.cssText = 'position:absolute;left:' + (STAGE_W / 2 - rootN.w * rootN.ax) + 'px;bottom:' + (STAGE_H / 2 - rootN.h * rootN.ay) + 'px;width:' + rootN.w + 'px;height:' + rootN.h + 'px;';
    map[name] = rootEl;

    // Cocos Creator：子节点坐标相对于「父节点的锚点」（父节点本地坐标原点）
    function build(node, parentNode, parentEl, parentPath) {
      var path = parentPath + '/' + node.name;
      var el = document.createElement('div');
      el.className = 'og-node';
      el.dataset.path = path;
      el.dataset.name = node.name;
      var st = el.style;
      st.position = 'absolute';
      st.left = (parentNode.ax * parentNode.w + node.x - node.ax * node.w) + 'px';
      st.bottom = (parentNode.ay * parentNode.h + node.y - node.ay * node.h) + 'px';
      st.width = node.w + 'px';
      st.height = node.h + 'px';
      if (node.sx !== 1 || node.sy !== 1) {
        st.transformOrigin = (node.ax * 100) + '% ' + ((1 - node.ay) * 100) + '%';
        st.transform = 'scale(' + node.sx + ',' + node.sy + ')';
      }
      if (node.rot) { st.transform = (st.transform || '') + ' rotate(' + (-node.rot) + 'deg)'; }
      if (node.op !== 255) st.opacity = node.op / 255;
      if (!node.act) st.display = 'none';
      el._nd = node;
      el._base = { leftNum: parseFloat(st.left) || 0, bottomNum: parseFloat(st.bottom) || 0, w: node.w, h: node.h };
      for (var li = 0; li < node.comps.length; li++) if (node.comps[li].t === 'layout') { el._layout = node.comps[li]; el.dataset.layout = JSON.stringify(node.comps[li]); }
      // 视觉组件
      for (var i = 0; i < node.comps.length; i++) {
        var c = node.comps[i];
        if (c.t === 'sprite') el.appendChild(spriteVisual(c, node, node.w, node.h));
        else if (c.t === 'label') { var lv = labelVisual(c, node, node.w, node.h); lv._comp = c; el.appendChild(lv); el._label = lv; }
        else if (c.t === 'rich') { var rv = richVisual(c, node, node.w, node.h); rv._comp = c; el.appendChild(rv); el._rich = rv; }
        else if (c.t === 'button') el.classList.add('og-btn');
      }
      parentEl.appendChild(el);
      map[path] = el;
      for (var k = 0; k < node.kids.length; k++) build(nodes[node.kids[k]], node, el, path);
      return el;
    }
    for (var k = 0; k < rootN.kids.length; k++) build(nodes[rootN.kids[k]], rootN, rootEl, name);
    stage.appendChild(rootEl);
    applyLayouts(stage);

    function norm(p) { return String(p).replace(/╱/g, '/').replace(/^\//, ''); }
    function find(p) {
      p = norm(p);
      if (map[p]) return map[p];
      if (map[name + '/' + p]) return map[name + '/' + p];
      // 原版常用短路径：匹配 "父级/.../名字" 末尾
      var hit = null, suffix = '/' + p, keys = Object.keys(map);
      for (var i = 0; i < keys.length; i++) { var k = keys[i]; if (k === p || k.endsWith(suffix)) { hit = map[k]; break; } }
      return hit;
    }
    function byName(nm) { return Array.prototype.slice.call(rootEl.querySelectorAll('[data-name="' + nm + '"]')); }
    function fitStage(s, tx, ty) { stage.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')'; }
    function on(path, fn, btnStyle) {
      var el = find(path); if (!el) { console.warn('on: missing', name, path); return null; }
      el.style.pointerEvents = 'auto';
      if (btnStyle !== false) el.style.cursor = 'pointer';
      el.addEventListener('click', function (e) { e.stopPropagation(); fn(e, el); });
      return el;
    }
    var handle = {
      name: name, def: def, outer: outer, stage: stage, root: rootEl, map: map,
      find: find, byName: byName, fitStage: fitStage, on: on,
      setText: function (p, text) {
        var el = find(p); if (!el) return false;
        var vis = el._label || el._rich || (el.querySelector('.og-label') || el.querySelector('.og-richtext'));
        if (!vis) return false;
        var sp = vis._textSpan || vis.querySelector('span');
        if (!sp) return false;
        if (el._rich) sp.innerHTML = richToHtml(text); else sp.innerHTML = esc(String(text)).replace(/\n/g, '<br>');
        if (root.OrigUI && root.OrigUI.onTextChange) root.OrigUI.onTextChange();
        return true;
      },
      show: function (p, on) { var el = find(p); if (el) el.style.display = (on === false) ? 'none' : ''; return el; },
      hide: function (p) { return handle.show(p, false); },
      clone: function (p) { var el = find(p); return el ? el.cloneNode(true) : null; },
      destroy: function () { if (outer.parentNode) outer.parentNode.removeChild(outer); }
    };
    // 自适应视口：750×1334 舞台等比缩放并居中
    handle.fit = function () {
      var s = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
      fitStage(s, (window.innerWidth - STAGE_W * s) / 2, (window.innerHeight - STAGE_H * s) / 2);
    };
    return handle;
  }

  // 原版 cc.Layout：HORIZONTAL=1, VERTICAL=2, GRID=3；容器按内容自适应（_resize===1）
  function applyLayouts(scope) {
    if (!scope) return;
    var els = scope.querySelectorAll('[data-layout]');
    for (var i = els.length - 1; i >= 0; i--) {
      var el = els[i];
      if (el.dataset.manual === '1') continue;
      if (el.style.display === 'none') continue;
      try { layoutEl(el, JSON.parse(el.dataset.layout)); } catch (e) { }
    }
  }
  function layoutEl(el, c) {
    var nd = el._nd, base = el._base; if (!nd || !base) return;
    var ax = nd.ax, ay = nd.ay, type = c.type | 0;
    if (!type) return;
    var kids = [];
    for (var i = 0; i < el.children.length; i++) { var k = el.children[i]; if (k.classList && k.classList.contains('og-node') && k.style.display !== 'none') kids.push(k); }
    if (!kids.length) return;
    var padL = c.padL || 0, padR = c.padR || 0, padT = c.padT || 0, padB = c.padB || 0, spX = c.spX || 0, spY = c.spY || 0;
    var W = base.w, H = base.h;
    var cw = [], ch = [];
    // 克隆节点没有 _nd/_base，退回读取内联样式宽高
    kids.forEach(function (k) { cw.push(k._curW != null ? k._curW : (k._nd ? k._nd.w : (parseFloat(k.style.width) || 0))); ch.push(k._curH != null ? k._curH : (k._nd ? k._nd.h : (parseFloat(k.style.height) || 0))); });
    function place(k, left, top, w, h) {
      k.style.left = left + 'px';
      k.style.top = 'auto';
      k.style.bottom = (H - top - h) + 'px';
    }
    function resizeContainer(tw, th) {
      el._curW = tw; el._curH = th;
      el.style.width = tw + 'px'; el.style.height = th + 'px';
      el.style.left = (base.leftNum + ax * (base.w - tw)) + 'px';
      el.style.bottom = (base.bottomNum + ay * (base.h - th)) + 'px';
      W = tw; H = th;
    }
    var sum = function (arr) { return arr.reduce(function (a, b) { return a + b; }, 0); };
    if (type === 1) {
      var tw = padL + padR + sum(cw) + spX * Math.max(0, kids.length - 1);
      var th = padT + padB + Math.max.apply(null, ch);
      if (c.resize === 1) resizeContainer(tw, th);
      var x = padL;
      kids.forEach(function (k, idx) { place(k, x, padT, cw[idx], ch[idx]); x += cw[idx] + spX; });
    } else if (type === 2) {
      var th2 = padT + padB + sum(ch) + spY * Math.max(0, kids.length - 1);
      var tw2 = padL + padR + Math.max.apply(null, cw);
      if (c.resize === 1) resizeContainer(tw2, th2);
      var y = padT;
      kids.forEach(function (k, idx) { place(k, padL, y, cw[idx], ch[idx]); y += ch[idx] + spY; });
    } else if (type === 3) {
      // GRID：先按固定 cellSize（若有）排；否则用第一个子节点尺寸作为单元
      var cellW = c.cell && c.cell.width ? c.cell.width : (cw[0] || 100);
      var cellH = c.cell && c.cell.height ? c.cell.height : (ch[0] || 100);
      var cols = Math.max(1, Math.floor((W - padL - padR + spX) / (cellW + spX)));
      kids.forEach(function (k, idx) { var r = Math.floor(idx / cols), colI = idx % cols; place(k, padL + colI * (cellW + spX), padT + r * (cellH + spY), cw[idx], ch[idx]); });
    }
  }

  // 文本适配（每个可见文本节点）：
  //  - SHRINK(ov=2) 标签、NONE(ov=0) 单行 Label、无 maxWidth 的 RichText：文字宽度超出节点盒子时等比缩小字号到放进盒子
  //  - CLAMP(ov=1) 由 CSS 换行裁剪；RESIZE_HEIGHT(ov=3) 与设了 maxWidth 的 RichText 由 CSS 换行，不缩字
  // 用 Range 量取真实文字宽度并按祖先缩放折算回布局像素；每次从 data-fs/data-lh 基准重算，可重复调用（对克隆节点同样有效）。
  function fitShrink(scope) {
    if (!scope || !scope.querySelectorAll) return;
    var visList = scope.querySelectorAll('.og-label, .og-richtext');
    for (var i = 0; i < visList.length; i++) {
      var vis = visList[i];
      if (!vis.getClientRects || !vis.getClientRects().length) continue;
      var node = vis.parentElement;
      if (!node || !node.classList || !node.classList.contains('og-node')) continue;
      var span = vis._textSpan || vis.querySelector('span'); if (!span) continue;
      var baseFs = parseFloat(vis.dataset.fs) || 20, baseLh = parseFloat(vis.dataset.lh) || Math.round(baseFs * 1.2);
      vis.style.fontSize = baseFs + 'px'; vis.style.lineHeight = baseLh + 'px';
      if ((span.textContent || '').trim() === '') continue;
      var isRich = vis.classList.contains('og-richtext');
      var ov = vis.dataset.ov;
      if (isRich) { if (vis.dataset.wrap === '1') continue; }
      else { if (ov === '1' || ov === '3') continue; }
      var allowW = parseFloat(node.style.width) || (node._nd ? node._nd.w : 0) || 0;
      if (allowW <= 0) continue;
      var effScale = function () { var r = vis.getBoundingClientRect(); return vis.offsetWidth > 0 ? (r.width / vis.offsetWidth) : 1; };
      var textW = function () {
        var sc = effScale(); var rg = document.createRange(); rg.selectNodeContents(span);
        var ls = rg.getClientRects(); if (!ls.length) return 0;
        // 单行文本可能被 <span> 等分成多段，取所有行的并集宽度
        var minL = Infinity, maxR = -Infinity; for (var k = 0; k < ls.length; k++) { if (ls[k].width < 0.5) continue; if (ls[k].left < minL) minL = ls[k].left; if (ls[k].right > maxR) maxR = ls[k].right; }
        return maxR > minL ? (maxR - minL) / (sc || 1) : 0;
      };
      var tw = textW();
      if (tw <= allowW + 1.5) continue;
      var fs = baseFs, lh = baseLh, tries = 0;
      while (tries++ < 5) {
        var ratio = allowW / tw;
        var nfs = Math.max(6, Math.floor(fs * ratio * 0.985));
        if (nfs >= fs) break;
        fs = nfs; lh = Math.max(8, Math.floor(baseLh * fs / baseFs));
        vis.style.fontSize = fs + 'px'; vis.style.lineHeight = lh + 'px';
        tw = textW();
        if (tw <= allowW + 1.5) break;
      }
    }
  }

  root.OrigUI = { render: render, frameInfo: frameInfo, richToHtml: richToHtml, fitShrink: fitShrink, applyLayouts: applyLayouts, F: F, P: P, STAGE_W: STAGE_W, STAGE_H: STAGE_H };
})(typeof window !== 'undefined' ? window : globalThis);
