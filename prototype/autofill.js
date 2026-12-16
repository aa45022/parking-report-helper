/*
 * 違停檢舉助手：官方檢舉網頁自動填表程式
 *
 * 用法：在官方檢舉網頁上執行（Safari 書籤）。畫面上方會出現一個框框，
 * 貼上 App 複製的「自動填表資料」，程式依欄位標籤找到對應的格子並填入。
 *
 * 原則：不填驗證碼、不勾同意條款、不上傳檔案、不按送出。
 * 第 2 版（2026-12-16）：全部縣市試用。違規事實找不到原文時用關鍵字與條號比對；違規事實是單選框或勾選框時勾那一項
 * （標籤像「同意、閱讀、聲明」的一律不碰）；「縣市」小選單；選了行政區才出現的路段選單，會自動再試兩次。
 */
(function () {
  'use strict';
  var SKIP = /驗證碼|認證碼|captcha|vaildcode|validcode|人機|密碼|password|附件|上傳|檔案/i;
  var CONSENT = /同意|閱讀|聲明|確認|個資|已詳|保證|切結|注意事項/;
  var ADDRESS = /地址|住址|通訊|戶籍|居住/;
  var RETRY_MS = [700, 1600];
  var PANEL_ID = 'prh-autofill-panel';

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\s*＊:：()（）［］\[\]、，,.。]/g, '');
  }
  function txt(n) { return n ? String(n.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }

  function visible(el) {
    if (window.__PRH_TEST__) return true;
    if (el.disabled || el.readOnly) return false;
    var r = el.getClientRects();
    if (!r.length) return false;
    var st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none';
  }

  function candidates() {
    var out = [];
    var nodes = document.querySelectorAll('input, select, textarea');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest('#' + PANEL_ID)) continue;
      if (el.tagName === 'INPUT') {
        var t = (el.getAttribute('type') || 'text').toLowerCase();
        if (['hidden', 'file', 'checkbox', 'radio', 'submit', 'button', 'image', 'reset', 'password'].indexOf(t) >= 0) continue;
      }
      if (el.disabled || el.readOnly) continue;
      if (!visible(el)) continue;
      out.push(el);
    }
    return out;
  }

  // 找出這個欄位的標籤文字（各種常見寫法都試）
  function labelText(el) {
    var t = [];
    if (el.id) {
      var l = document.querySelector('label[for="' + cssEsc(el.id) + '"]');
      if (l) t.push(txt(l));
    }
    var lb = el.getAttribute('aria-labelledby');
    if (lb) lb.split(/\s+/).forEach(function (id) { var n = document.getElementById(id); if (n) t.push(txt(n)); });
    ['aria-label', 'placeholder', 'title', 'name', 'id'].forEach(function (a) { var v = el.getAttribute(a); if (v) t.push(v); });
    var pl = el.closest('label');
    if (pl) t.push(txt(pl));
    var td = el.closest('td');
    if (td) {
      var prevCell = td.previousElementSibling;
      if (prevCell && txt(prevCell).length <= 40) t.push(txt(prevCell));
      var tr = td.parentElement, th = tr && tr.querySelector('th');
      if (th) t.push(txt(th));
    }
    var node = el, depth = 0;
    while (node && node !== document.body && depth < 4) {
      var sib = node.previousElementSibling;
      while (sib && !txt(sib)) sib = sib.previousElementSibling;
      if (sib) {
        var s = txt(sib);
        if (s.length <= 40) { t.push(s); break; }
      }
      node = node.parentElement; depth++;
    }
    return norm(t.join(' '));
  }

  function score(text, labels) {
    var best = 0;
    for (var i = 0; i < labels.length; i++) {
      var k = norm(labels[i]);
      var w = /[^\x00-\x7f]/.test(k) ? 3 : 1; // 中文標籤比英文屬性名稱可靠
      if (k && text.indexOf(k) >= 0) best = Math.max(best, k.length * w + (text === k ? 5 : 0));
    }
    return best;
  }

  function setValue(el, v) {
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, v); else el.value = v;
    ['input', 'change', 'keyup', 'blur'].forEach(function (ev) { el.dispatchEvent(new Event(ev, { bubbles: true })); });
  }

  function numbersIn(s) { return (String(s).match(/\d+/g) || []).map(Number); }

  function pickOption(sel, f) {
    var opts = Array.prototype.slice.call(sel.options);
    var i;
    if (f.kind === 'date') {
      for (i = 0; i < opts.length; i++) {
        var n = numbersIn(opts[i].text + ' ' + opts[i].value);
        for (var j = 0; j + 1 < n.length; j++) if (n[j] === f.m && n[j + 1] === f.d) return opts[i];
      }
      return null;
    }
    var v = norm(f.value);
    if (!v && !f.match) return null;
    if (v) for (i = 0; i < opts.length; i++) if (norm(opts[i].text) === v || norm(opts[i].value) === v) return opts[i];
    if (f.kind === 'time') return null; // 時間只接受完全相同，避免「14:32」誤選到「14」
    var minLen = f.kind === 'choice' ? 6 : 2; // 違規事實不接受太短的選項，避免「停車」這種字誤選
    if (v) for (i = 0; i < opts.length; i++) { var o = norm(opts[i].text); if (o.length >= minLen && (o.indexOf(v) >= 0 || v.indexOf(o) >= 0)) return opts[i]; }
    if (f.match) {
      for (i = 0; i < opts.length; i++) if (keywordHit(opts[i].text, f.match)) return opts[i];
      for (i = 0; i < opts.length; i++) if (codeHit(opts[i].text, f.match)) return opts[i];
    }
    return null;
  }

  /* 關鍵字：all 每一組至少有一個詞、none 一個都不能有（資料在 data/autofill.json 的 violation_match） */
  function noneHit(t, m) { return (m.none || []).some(function (w) { return t.indexOf(norm(w)) >= 0; }); }
  function keywordHit(text, m) {
    var t = norm(text);
    if (!m.all || !m.all.length || noneHit(t, m)) return false;
    return m.all.every(function (group) { return group.some(function (w) { return t.indexOf(norm(w)) >= 0; }); });
  }
  /* 條號：例如 56-1-1，後面不能再接數字（避免 56-1-10 身障車位） */
  function codeHit(text, m) {
    var t = norm(text);
    if (noneHit(t, m)) return false;
    return (m.codes || []).some(function (c) {
      var k = norm(c), i = t.indexOf(k);
      while (i >= 0) { if (!/[0-9]/.test(t.charAt(i + k.length))) return true; i = t.indexOf(k, i + 1); }
      return false;
    });
  }

  function looksLikeRange(sel, max) {
    var n = 0;
    for (var i = 0; i < sel.options.length; i++) { var x = numbersIn(sel.options[i].text); if (x.length === 1 && x[0] <= max) n++; }
    return n >= Math.min(12, max);
  }
  function nextSelect(el) {
    var all = Array.prototype.slice.call(document.querySelectorAll('select'));
    var i = all.indexOf(el);
    return i >= 0 && i + 1 < all.length ? all[i + 1] : null;
  }
  function setSelectNumber(sel, num) {
    for (var i = 0; i < sel.options.length; i++) {
      var x = numbersIn(sel.options[i].text);
      if (x.length === 1 && x[0] === num) { setValue(sel, sel.options[i].value); return true; }
    }
    return false;
  }

  function fillOne(el, f) {
    var type = (el.getAttribute('type') || '').toLowerCase();
    if (el.tagName === 'SELECT') {
      if (f.kind === 'time') {
        var exact = pickOption(el, f);
        if (exact) { setValue(el, exact.value); return true; }
        if (looksLikeRange(el, 23) && setSelectNumber(el, f.h)) {
          var ms = nextSelect(el);
          if (ms && looksLikeRange(ms, 59)) { setSelectNumber(ms, f.min); mark(ms); }
          return true;
        }
        return false;
      }
      var opt = pickOption(el, f);
      if (!opt) return false;
      setValue(el, opt.value);
      return true;
    }
    if (f.kind === 'date' && type === 'date') { setValue(el, f.iso); return true; }
    if (f.kind === 'time' && type === 'time') { setValue(el, f.value); return true; }
    if (f.kind === 'plate') {
      var box = el.parentElement, depth = 0, inputs = [];
      while (box && depth < 3) {
        inputs = Array.prototype.slice.call(box.querySelectorAll('input')).filter(function (x) {
          var t = (x.getAttribute('type') || 'text').toLowerCase();
          return t === 'text' || t === '';
        });
        if (inputs.length >= 2) break;
        box = box.parentElement; depth++;
      }
      if (inputs.length === 2 && f.parts && f.parts.length === 2) {
        setValue(inputs[0], f.parts[0]); setValue(inputs[1], f.parts[1]); mark(inputs[0]); mark(inputs[1]);
        return true;
      }
    }
    var v = String(f.value);
    var max = parseInt(el.getAttribute('maxlength'), 10);
    if (max > 0 && v.length > max) v = v.slice(0, max);
    setValue(el, v);
    return true;
  }

  function mark(el) {
    el.style.outline = '3px solid #1d7a4e';
    el.style.outlineOffset = '1px';
    el.style.backgroundColor = '#e3f3ea';
  }

  /* 單選框、勾選框旁邊的文字 */
  function choiceLabel(el) {
    var t = [];
    if (el.id) { var l = document.querySelector('label[for="' + cssEsc(el.id) + '"]'); if (l) t.push(txt(l)); }
    var pl = el.closest('label');
    if (pl) t.push(txt(pl));
    var s = '', sib = el.nextSibling;
    while (sib && s.length < 120) {
      if (sib.nodeType === 1 && /^(INPUT|SELECT|TEXTAREA|BR)$/.test(sib.tagName)) break;
      s += sib.textContent || ''; sib = sib.nextSibling;
    }
    if (s.trim()) t.push(s.trim());
    return t.join(' ').replace(/\s+/g, ' ').trim();
  }
  /* 違規事實是單選框或勾選框時：勾最像的那一項；像「同意、閱讀、聲明」的框一律不碰 */
  function fillChoice(f, used) {
    var items = Array.prototype.slice.call(document.querySelectorAll('input[type=radio], input[type=checkbox]')).filter(function (b) {
      return !b.closest('#' + PANEL_ID) && !b.disabled && visible(b) && used.indexOf(b) < 0;
    }).map(function (b) { return { el: b, text: choiceLabel(b) }; }).filter(function (it) { return it.text && !CONSENT.test(it.text); });
    var list = items.map(function (it) { return { text: it.text, value: '' }; });
    var opt = pickOption({ options: list }, f);
    if (!opt) return null;
    var hit = items[list.indexOf(opt)].el;
    hit.checked = true;
    ['input', 'change'].forEach(function (ev) { hit.dispatchEvent(new Event(ev, { bubbles: true })); });
    mark(hit.closest('label') || hit);
    return hit;
  }
  /* 「縣市」這種只有幾個選項的小選單（例如新北的「新北市／非新北市」）：標籤對不上時，找選項完全相同的那一個 */
  function fillSmallSelect(f, used) {
    var v = norm(f.value), sels = Array.prototype.slice.call(document.querySelectorAll('select'));
    for (var i = 0; i < sels.length; i++) {
      var sel = sels[i];
      if (used.indexOf(sel) >= 0 || sel.closest('#' + PANEL_ID) || !visible(sel) || sel.options.length > 6) continue;
      for (var j = 0; j < sel.options.length; j++) if (norm(sel.options[j].text) === v) { setValue(sel, sel.options[j].value); return sel; }
    }
    return null;
  }

  function fill(data, used) {
    var els = candidates();
    var info = els.map(function (el) { return { el: el, text: labelText(el) }; });
    used = used || [];
    var report = [];
    var fields = (data.fields || []).filter(function (f) { return f && f.value; }).slice();
    fields.sort(function (a, b) {
      var la = Math.max.apply(null, a.labels.map(function (x) { return norm(x).length; }));
      var lb = Math.max.apply(null, b.labels.map(function (x) { return norm(x).length; }));
      return lb - la;
    });
    fields.forEach(function (f) {
      var best = null, bestScore = 0;
      info.forEach(function (it) {
        if (used.indexOf(it.el) >= 0 || SKIP.test(it.text)) return;
        if (f.selectOnly && (it.el.tagName !== 'SELECT' || ADDRESS.test(it.text))) return;
        var s = score(it.text, f.labels);
        if (s && f.prefer && it.el.tagName.toLowerCase() === f.prefer) s += 3;
        if (s > bestScore) { bestScore = s; best = it; }
      });
      var ok = false;
      if (best) {
        try { ok = fillOne(best.el, f); } catch (e) { ok = false; }
        if (ok) { used.push(best.el); mark(best.el); }
      }
      if (!ok && f.smallSelect) { var ss = fillSmallSelect(f, used); if (ss) { used.push(ss); mark(ss); ok = true; } }
      if (!ok && f.kind === 'choice') { var cb = fillChoice(f, used); if (cb) { used.push(cb); ok = true; } }
      report.push({ name: f.name || f.labels[0], ok: ok });
    });
    return report;
  }
  /* 選了行政區才載入的路段選單：沒填到的欄位，隔一下再試（最多 2 次），已填好的格子不會再動 */
  function fillWithRetry(data, onUpdate, delays) {
    var used = [], report = fill(data, used);
    if (onUpdate) onUpdate(report);
    var names = function () { return report.filter(function (r) { return !r.ok; }).map(function (r) { return r.name; }); };
    var waits = delays || RETRY_MS;
    var step = function (i) {
      if (i >= waits.length || !names().length) return Promise.resolve(report);
      return new Promise(function (res) { setTimeout(res, waits[i]); }).then(function () {
        var miss = names();
        var again = fill({ fields: (data.fields || []).filter(function (f) { return miss.indexOf(f.name || f.labels[0]) >= 0; }) }, used);
        again.forEach(function (r) { if (r.ok) report.forEach(function (x) { if (x.name === r.name) x.ok = true; }); });
        if (onUpdate) onUpdate(report);
        return step(i + 1);
      });
    };
    return step(0);
  }

  function panel() {
    var old = document.getElementById(PANEL_ID);
    if (old) old.remove();
    var p = document.createElement('div');
    p.id = PANEL_ID;
    p.setAttribute('style', 'position:fixed;left:8px;right:8px;top:8px;z-index:2147483647;background:#fff;color:#15202b;border:2px solid #1d5bab;border-radius:12px;padding:12px;font:15px/1.5 -apple-system,"PingFang TC",sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);max-height:70vh;overflow:auto');
    p.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>違停自動填表</b><button type="button" data-x style="font:inherit;border:1px solid #ccc;background:#f4f4f4;border-radius:8px;padding:4px 12px">關閉</button></div>' +
      '<div data-body><p style="margin:8px 0">在下面框框<b>長按 → 貼上</b>，就會自動填好。</p>' +
      '<textarea data-in rows="3" style="width:100%;box-sizing:border-box;font:inherit;border:1px solid #999;border-radius:8px;padding:8px" placeholder="長按這裡，選「貼上」"></textarea></div>';
    document.body.appendChild(p);
    p.querySelector('[data-x]').onclick = function () { p.remove(); };
    return p;
  }

  function showReport(p, report) {
    var okN = report.filter(function (r) { return r.ok; }).length;
    var miss = report.filter(function (r) { return !r.ok; }).map(function (r) { return r.name; });
    var body = p.querySelector('[data-body]');
    var clip = body.querySelector('[data-clip]');
    body.innerHTML = '';
    var h = document.createElement('p');
    h.style.margin = '8px 0';
    h.textContent = '已填好 ' + okN + ' 欄（綠色框）。';
    body.appendChild(h);
    if (miss.length) {
      var m = document.createElement('p');
      m.style.margin = '0 0 8px';
      m.style.color = '#9a5b00';
      m.textContent = '這些欄位沒找到，請自己填：' + miss.join('、');
      body.appendChild(m);
    }
    var n = document.createElement('p');
    n.style.margin = '0';
    n.textContent = '請檢查內容，再自己輸入驗證碼、上傳照片、按送出。如果頁面換到下一步，可以再點一次書籤繼續填。';
    body.appendChild(n);
    if (clip) body.appendChild(clip);
  }

  function parse(t) {
    try { var d = JSON.parse(t); return d && d.app === 'prh' && Array.isArray(d.fields) ? d : null; } catch (e) { return null; }
  }

  function start() {
    if (typeof __PRH_DATA !== 'undefined' && __PRH_DATA) {
      var r = fill(__PRH_DATA);
      if (typeof completion === 'function') completion('已填好 ' + r.filter(function (x) { return x.ok; }).length + ' 欄');
      return r;
    }
    var p = panel();
    var ta = p.querySelector('[data-in]');
    var go = function () {
      var d = parse(ta.value);
      if (!d) return;
      ta.value = '';  // 個資不留在網頁上的輸入框
      fillWithRetry(d, function (r) { showReport(p, r); });
      clearClipboard(p);
    };
    ta.addEventListener('input', go);
    ta.addEventListener('paste', function (e) {
      // 在「貼上」這個動作裡直接填，瀏覽器才允許順便清除剪貼簿
      var t = e.clipboardData && e.clipboardData.getData('text');
      if (t) { e.preventDefault(); ta.value = t; go(); } else setTimeout(go, 0);
    });
    try { ta.focus(); } catch (e) {}
  }

  /* 填好後把剪貼簿換成一個空白，個人資料不會留在手機的剪貼簿；瀏覽器不允許時，請使用者回 App 清除 */
  function clearClipboard(p) {
    var say = function (t) {
      var body = p.querySelector('[data-body]'); if (!body) return;
      var c = document.createElement('p');
      c.setAttribute('data-clip', '');
      c.style.margin = '8px 0 0'; c.style.fontSize = '13px'; c.style.color = '#4a5560';
      c.textContent = t;
      body.appendChild(c);
    };
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) { say('剪貼簿沒能自動清除，請回 App 按「清除剪貼簿」。'); return; }
      navigator.clipboard.writeText(' ').then(function () { say('剪貼簿已清除，個人資料不會留在剪貼簿。'); },
        function () { say('剪貼簿沒能自動清除，請回 App 按「清除剪貼簿」。'); });
    } catch (e) { say('剪貼簿沒能自動清除，請回 App 按「清除剪貼簿」。'); }
  }

  if (window.__PRH_TEST__) { window.__PRH_FILL__ = fill; window.__PRH_FILL_RETRY__ = fillWithRetry; } else start();
})();
