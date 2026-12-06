/* ============================================================================
   dsh-novel-writer 技术文档交互引擎（零依赖）
   核心能力：
   1. 22 个工具单一事实源（侧栏 / 过滤 / Ctrl+K 命令搜索 / 上下页）
   2. 悬停预取 + 内存缓存 + PJAX 软导航（HTTP/HTTPS 下点击切换 <15ms，file:// 自动降级原生跳转）
   3. 响应式表格包裹、代码块一键复制、移动端抽屉、右侧目录高亮（零 Observer 泄漏）
   ========================================================================== */
(function () {
  'use strict';

  var TOOLS = [
    { g: '章节与文稿', file: 'novel-books',        name: 'novel_books',        title: '列出作品',   kw: '书库 作品列表 目录 字数 books' },
    { g: '章节与文稿', file: 'novel-chapters',     name: 'novel_chapters',     title: '列出章节',   kw: '章节清单 章号 标题 行数 chapters' },
    { g: '章节与文稿', file: 'novel-read',         name: 'novel_read',         title: '阅读正文',   kw: '读取 分段 行号 原文 read' },
    { g: '章节与文稿', file: 'novel-new-chapter',  name: 'novel_new_chapter',  title: '新建章节',   kw: '建章 保存 定稿 plan postWriteAudit' },
    { g: '章节与文稿', file: 'novel-chapter-brief', name: 'novel_chapter_brief', title: '开写包',   kw: '动笔前 承接口 锚段 骨架 基线 伏笔 brief' },
    { g: '章节与文稿', file: 'novel-draft',        name: 'novel_draft',        title: '草稿镜像',   kw: '实时写作 逐段 阈值 chatWriting draft' },
    { g: '章节与文稿', file: 'novel-import',       name: 'novel_import',       title: '批量导入',   kw: '导入 扫描 外部稿件 分组 import' },
    { g: '章节与文稿', file: 'novel-keywords',     name: 'novel_keywords',     title: '关键词统计', kw: '高频词 二字组 三字组 keywords' },

    { g: '分析与测量', file: 'novel-style-report',      name: 'novel_style_report',      title: '风格画像报告', kw: '六维基线 氛围光谱 12维 题材 风格判断 report' },
    { g: '分析与测量', file: 'novel-style-check',       name: 'novel_style_check',       title: '风格自检',     kw: '相似度 偏差清单 场景分带 直白度 check' },
    { g: '分析与测量', file: 'novel-fix-plan',          name: 'novel_fix_plan',          title: '改稿台',       kw: '待办 复测 对抗审计 套话 原地打转 大纲漏写 audit fix' },
    { g: '分析与测量', file: 'novel-sentence-analysis', name: 'novel_sentence_analysis', title: '句式模式分析', kw: '九类句式 句长 情感曲线 情感量化 矛盾指数 sentence' },
    { g: '分析与测量', file: 'novel-semantic-search',   name: 'novel_semantic_search',   title: '语义检索',     kw: '向量 离线 ONNX bge-small-zh 检索 search' },

    { g: '设定、剧情与资料', file: 'novel-plot',     name: 'novel_plot',     title: '伏笔登记表', kw: '伏笔 钩子 graph 结构视图 生命周期 出场矩阵 plot' },
    { g: '设定、剧情与资料', file: 'novel-settings', name: 'novel_settings', title: '设定五张表', kw: '人物 地点 道具 时间线 世界观 题材包 packs settings' },
    { g: '设定、剧情与资料', file: 'novel-lexicon',  name: 'novel_lexicon',  title: '必用词表',   kw: '专有名词 惯用词 替身词 词表 lexicon' },
    { g: '设定、剧情与资料', file: 'novel-summary',  name: 'novel_summary',  title: '章节摘要',   kw: '摘要 前情 回忆 summary' },
    { g: '设定、剧情与资料', file: 'novel-outline',  name: 'novel_outline',  title: '创作资料',   kw: '原创模式 大纲 钩子 设定库 creationProfile outline' },

    { g: '审计与配置', file: 'novel-continuity-check', name: 'novel_continuity_check', title: '连贯性审计', kw: '衔接 OOC 大纲走偏 时间硬跳 人物缺场 continuity' },
    { g: '审计与配置', file: 'novel-sentence-config',  name: 'novel_sentence_config',  title: '开关配置',   kw: '工具开关 预设 preset 容差 提示词档位 UI config' },
    { g: '审计与配置', file: 'novel-diagnose',         name: 'novel_diagnose',         title: '诊断报告',   kw: '排障 日志 体检 脱敏 分享 diagnose' },
    { g: '审计与配置', file: 'novel-delete-book',      name: 'novel_delete_book',      title: '按书删除',   kw: '删除 回收站 恢复 彻底删除 trash delete' }
  ];

  var TOOL_MAP = Object.create(null);
  for (var i = 0; i < TOOLS.length; i++) TOOL_MAP[TOOLS[i].file] = TOOLS[i];

  var CAN_PJAX = (location.protocol === 'http:' || location.protocol === 'https:') &&
                 typeof window.fetch === 'function' &&
                 typeof window.DOMParser === 'function' &&
                 window.history && typeof window.history.pushState === 'function';

  var pageCache = new Map();
  var inflight = new Map();
  var activeTocObserver = null;
  var navSeq = 0;
  var renderedPathname = location.pathname;

  function safeDecodeHash(hash) {
    if (!hash || hash.charAt(0) !== '#') return '';
    try { return decodeURIComponent(hash.slice(1)); } catch (e) { return hash.slice(1); }
  }

  var side = document.getElementById('docsSide');
  var mainEl = document.querySelector('.docs__main');
  var pager = document.getElementById('docsPager');
  var toc = document.getElementById('docsToc');
  var crumbEl = document.querySelector('.docs__crumb');
  var progressEl = document.getElementById('docsProgress');
  var menuBtn = document.getElementById('docsMenuBtn');
  var backdrop = document.getElementById('docsBackdrop');

  function getPageKey(pathname) {
    var seg = (pathname || location.pathname).split('/').pop() || 'index.html';
    var key = seg.replace(/\.html$/i, '');
    return key === '' ? 'index' : key;
  }

  function currentKey() {
    return getPageKey(location.pathname);
  }

  /* ------------------------------------------------ 1. 左侧导航（只构建一次） */
  function buildSidebar() {
    if (!side) return;
    var groups = [];
    var groupIdx = Object.create(null);
    for (var i = 0; i < TOOLS.length; i++) {
      var t = TOOLS[i];
      if (groupIdx[t.g] === undefined) {
        groupIdx[t.g] = groups.length;
        groups.push({ name: t.g, items: [] });
      }
      groups[groupIdx[t.g]].items.push(t);
    }

    var html =
      '<div class="docs__side-search">' +
        '<input type="search" class="docs__side-input" id="sideFilter" placeholder="筛选 22 个工具…" aria-label="筛选工具导航" autocomplete="off">' +
      '</div>' +
      '<a class="docs__side-home" href="index.html" data-doc-key="index">' +
        '<span>文档总览</span><span class="docs__side-count">22</span>' +
      '</a>';

    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      html += '<div class="docs__side-group" data-group="' + grp.name + '">' +
        '<h4><span>' + grp.name + '</span><span>' + grp.items.length + '</span></h4>';
      for (var k = 0; k < grp.items.length; k++) {
        var item = grp.items[k];
        html +=
          '<a class="docs__side-link" href="' + item.file + '.html" data-doc-key="' + item.file + '" data-search="' +
          (item.name + ' ' + item.title + ' ' + item.g + ' ' + item.kw).toLowerCase() + '">' +
            '<span class="docs__side-name">' + item.name + '</span>' +
            '<span class="docs__side-title">' + item.title + '</span>' +
          '</a>';
      }
      html += '</div>';
    }
    html += '<div class="docs__side-empty" id="sideFilterEmpty" hidden>没有匹配的工具</div>';
    side.innerHTML = html;

    var sideInput = document.getElementById('sideFilter');
    var sideEmpty = document.getElementById('sideFilterEmpty');
    if (sideInput) {
      sideInput.addEventListener('input', function () {
        var q = sideInput.value.trim().toLowerCase();
        var grpEls = side.querySelectorAll('.docs__side-group');
        var totalShown = 0;
        for (var gi = 0; gi < grpEls.length; gi++) {
          var links = grpEls[gi].querySelectorAll('.docs__side-link');
          var grpShown = 0;
          for (var li = 0; li < links.length; li++) {
            var hay = links[li].getAttribute('data-search') || '';
            var match = !q || hay.indexOf(q) !== -1;
            links[li].hidden = !match;
            if (match) grpShown++;
          }
          grpEls[gi].hidden = grpShown === 0;
          totalShown += grpShown;
        }
        if (sideEmpty) sideEmpty.hidden = totalShown > 0;
      });
    }
  }

  function syncSidebarActive(key) {
    if (!side) return;
    var links = side.querySelectorAll('[data-doc-key]');
    for (var i = 0; i < links.length; i++) {
      var active = links[i].getAttribute('data-doc-key') === key;
      links[i].classList.toggle('is-current', active);
      if (active) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
  }

  /* ----------------------------------------------------------- 2. 上下页卡片 */
  function renderPager(key) {
    if (!pager) return;
    if (key === 'index') {
      pager.innerHTML =
        '<span></span>' +
        '<a class="is-next" href="' + TOOLS[0].file + '.html"><span>从第一个工具开始 →</span><b>' + TOOLS[0].name + '</b><em>' + TOOLS[0].title + '</em></a>';
      return;
    }
    var idx = -1;
    for (var i = 0; i < TOOLS.length; i++) {
      if (TOOLS[i].file === key) { idx = i; break; }
    }
    var prev = idx > 0 ? TOOLS[idx - 1] : null;
    var next = idx >= 0 && idx < TOOLS.length - 1 ? TOOLS[idx + 1] : null;
    var html = prev
      ? '<a class="spotlight" href="' + prev.file + '.html"><span>← 上一个</span><b>' + prev.name + '</b><em>' + prev.title + '</em></a>'
      : '<a class="spotlight" href="index.html"><span>← 返回总览</span><b>技术文档总览</b><em>全部 22 个工具</em></a>';
    html += next
      ? '<a class="spotlight is-next" href="' + next.file + '.html"><span>下一个 →</span><b>' + next.name + '</b><em>' + next.title + '</em></a>'
      : '<span></span>';
    pager.innerHTML = html;
  }

  /* -------------------------------------------------- 3. 右侧目录与高亮监听 */
  function renderToc() {
    if (activeTocObserver) {
      activeTocObserver.disconnect();
      activeTocObserver = null;
    }
    if (!toc) return;
    var doc = document.querySelector('.doc');
    if (!doc) { toc.style.display = 'none'; return; }

    var heads = Array.prototype.slice.call(doc.querySelectorAll('h2'));
    if (heads.length < 2) {
      toc.style.display = 'none';
      toc.innerHTML = '';
      return;
    }
    toc.style.display = '';
    var items = [];
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      if (!h.id) {
        h.id = 'sec-' + (i + 1) + '-' + h.textContent.trim().replace(/[^\u4e00-\u9fa5a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
      }
      items.push({ id: h.id, text: h.textContent.trim() });
    }

    toc.innerHTML =
      '<h4>本页内容</h4>' +
      items.map(function (it) { return '<a href="#' + it.id + '">' + it.text + '</a>'; }).join('') +
      '<a class="docs__toc-top" href="#top">↑ 返回顶部</a>';

    var links = Array.prototype.slice.call(toc.querySelectorAll('a:not(.docs__toc-top)'));
    if (links.length) links[0].classList.add('is-active');

    if ('IntersectionObserver' in window) {
      activeTocObserver = new IntersectionObserver(function (entries) {
        for (var e = 0; e < entries.length; e++) {
          if (!entries[e].isIntersecting) continue;
          var targetHash = '#' + entries[e].target.id;
          for (var l = 0; l < links.length; l++) {
            links[l].classList.toggle('is-active', links[l].getAttribute('href') === targetHash);
          }
        }
      }, { rootMargin: '-76px 0px -68% 0px', threshold: 0 });
      for (var hi = 0; hi < heads.length; hi++) activeTocObserver.observe(heads[hi]);
    }
  }

  /* ------------------------------------ 4. 正文增强（表格包裹 / 复制 / 总览筛选） */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return Promise.resolve(ok);
  }

  function enhanceArticle(rootDoc) {
    var doc = rootDoc || document.querySelector('.doc');
    if (!doc) return;

    // 4a. 包裹表格防横向溢出
    var tables = doc.querySelectorAll('table');
    for (var i = 0; i < tables.length; i++) {
      var tbl = tables[i];
      if (tbl.parentElement && tbl.parentElement.classList.contains('doc__table-wrap')) continue;
      var wrap = document.createElement('div');
      wrap.className = 'doc__table-wrap';
      tbl.parentNode.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);
    }

    // 4b. 给 <pre> 和 .formula 注入复制按钮
    var blocks = doc.querySelectorAll('pre, .formula');
    for (var j = 0; j < blocks.length; j++) {
      var el = blocks[j];
      if (el.parentElement && el.parentElement.classList.contains('doc__code-wrap')) continue;
      var box = document.createElement('div');
      box.className = 'doc__code-wrap' + (el.tagName === 'PRE' ? ' doc__code-wrap--dark' : '');
      el.parentNode.insertBefore(box, el);
      box.appendChild(el);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'doc__copy-btn';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制代码');
      box.appendChild(btn);
    }

    // 4a-bis. 为工具总览卡片挂接跟随鼠标泛光类
    var toolCards = doc.querySelectorAll('.tools__card');
    for (var tc = 0; tc < toolCards.length; tc++) toolCards[tc].classList.add('spotlight');

    // 4c. 总览页分组筛选按钮
    var filterWrap = doc.querySelector('#toolsFilterBar');
    if (filterWrap) {
      var btns = Array.prototype.slice.call(filterWrap.querySelectorAll('.tools__filter-btn'));
      var groups = Array.prototype.slice.call(doc.querySelectorAll('.tools__group'));
      filterWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('.tools__filter-btn');
        if (!btn) return;
        var g = btn.getAttribute('data-group');
        for (var b = 0; b < btns.length; b++) {
          var on = btns[b] === btn;
          btns[b].classList.toggle('is-active', on);
          btns[b].setAttribute('aria-pressed', String(on));
        }
        for (var gr = 0; gr < groups.length; gr++) {
          var visible = g === 'all' || groups[gr].getAttribute('data-group') === g;
          groups[gr].hidden = !visible;
          groups[gr].classList.remove('is-entering');
          if (visible) {
            (function (el) {
              window.requestAnimationFrame(function () { el.classList.add('is-entering'); });
            })(groups[gr]);
          }
        }
      });
    }
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.doc__copy-btn') : null;
    if (!btn || btn.dataset.busy === '1') return;
    var wrap = btn.closest('.doc__code-wrap');
    var code = wrap ? wrap.querySelector('pre, .formula') : null;
    if (!code) return;
    copyText(code.innerText || code.textContent || '').then(function (ok) {
      if (!ok) return;
      btn.dataset.busy = '1';
      btn.classList.add('is-done');
      btn.textContent = '已复制';
      window.setTimeout(function () {
        btn.classList.remove('is-done');
        btn.textContent = '复制';
        btn.dataset.busy = '0';
      }, 1400);
    });
  });

  /* --------------------------------------------------- 5. 移动端侧栏抽屉控制 */
  function setDrawerOpen(open) {
    if (!side || !menuBtn || !backdrop) return;
    var wasOpen = side.classList.contains('is-open');
    side.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? '收起工具导航' : '展开工具导航');
    backdrop.hidden = !open;
    if (open) {
      var sideInput = side.querySelector('#sideFilter');
      if (sideInput && window.innerWidth <= 960) {
        try { sideInput.focus({ preventScroll: true }); } catch (e) {}
      }
    } else if (wasOpen) {
      try { menuBtn.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  if (menuBtn && backdrop) {
    menuBtn.addEventListener('click', function () {
      setDrawerOpen(!side.classList.contains('is-open'));
    });
    backdrop.addEventListener('click', function () { setDrawerOpen(false); });
  }

  /* ------------------------------------------------ 6. Ctrl+K 命令搜索面板 */
  var cmdkEl = null;
  var cmdkInput = null;
  var cmdkList = null;
  var cmdkResults = [];
  var cmdkIndex = 0;

  function ensureCmdk() {
    if (cmdkEl) return;
    cmdkEl = document.createElement('div');
    cmdkEl.className = 'cmdk';
    cmdkEl.id = 'docsCmdk';
    cmdkEl.hidden = true;
    cmdkEl.setAttribute('role', 'dialog');
    cmdkEl.setAttribute('aria-modal', 'true');
    cmdkEl.setAttribute('aria-label', '快速搜索技术文档');
    cmdkEl.innerHTML =
      '<div class="cmdk__dialog">' +
        '<div class="cmdk__head">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
          '<input type="search" class="cmdk__input" id="cmdkInput" placeholder="搜索工具名、中文标题或关键词（如 基线 / 伏笔 / OOC / 回收站）…" autocomplete="off">' +
          '<span class="cmdk__esc">ESC</span>' +
        '</div>' +
        '<div class="cmdk__list" id="cmdkList" role="listbox"></div>' +
        '<div class="cmdk__foot"><span>↑↓ 移动 · Enter 打开 · Esc 关闭</span><span>共 22 个工具 + 总览</span></div>' +
      '</div>';
    document.body.appendChild(cmdkEl);

    cmdkInput = document.getElementById('cmdkInput');
    cmdkList = document.getElementById('cmdkList');

    cmdkEl.addEventListener('click', function (e) {
      if (e.target === cmdkEl) closeCmdk();
      var item = e.target.closest('.cmdk__item');
      if (item) {
        closeCmdk();
        if (CAN_PJAX) {
          e.preventDefault();
          navigateTo(item.getAttribute('href'), true);
        }
      }
    });

    cmdkInput.addEventListener('input', function () {
      cmdkIndex = 0;
      renderCmdk(cmdkInput.value);
    });

    cmdkInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdkResults.length) {
          cmdkIndex = (cmdkIndex + 1) % cmdkResults.length;
          highlightCmdk();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (cmdkResults.length) {
          cmdkIndex = (cmdkIndex - 1 + cmdkResults.length) % cmdkResults.length;
          highlightCmdk();
        }
      } else if (e.key === 'Enter' && cmdkResults[cmdkIndex]) {
        e.preventDefault();
        var targetHref = cmdkResults[cmdkIndex].href;
        closeCmdk();
        if (CAN_PJAX) navigateTo(targetHref, true);
        else location.href = targetHref;
      }
    });
  }

  function renderCmdk(query) {
    var q = (query || '').trim().toLowerCase();
    var all = [{ href: 'index.html', name: '技术文档总览', title: '22 个工具索引、选型对照表与共同约定', g: '总览', search: 'index 总览 工具列表 版本 约定' }];
    for (var i = 0; i < TOOLS.length; i++) {
      var t = TOOLS[i];
      all.push({
        href: t.file + '.html',
        name: t.name,
        title: t.title,
        g: t.g,
        search: (t.name + ' ' + t.file + ' ' + t.title + ' ' + t.g + ' ' + t.kw).toLowerCase()
      });
    }
    cmdkResults = q ? all.filter(function (x) { return x.search.indexOf(q) !== -1; }) : all;
    if (!cmdkResults.length) {
      cmdkList.innerHTML = '<div class="cmdk__empty">未找到包含「' + query.replace(/</g, '&lt;') + '」的工具</div>';
      return;
    }
    cmdkList.innerHTML = cmdkResults.map(function (it, idx) {
      return '<a class="cmdk__item' + (idx === cmdkIndex ? ' is-selected' : '') + '" href="' + it.href + '" role="option">' +
        '<span class="cmdk__item-main"><span class="cmdk__item-name">' + it.name + '</span><span class="cmdk__item-title">' + it.title + '</span></span>' +
        '<span class="cmdk__item-group">' + it.g + '</span></a>';
    }).join('');
  }

  function highlightCmdk() {
    if (!cmdkList) return;
    var items = cmdkList.querySelectorAll('.cmdk__item');
    for (var i = 0; i < items.length; i++) {
      var on = i === cmdkIndex;
      items[i].classList.toggle('is-selected', on);
      if (on && items[i].scrollIntoView) items[i].scrollIntoView({ block: 'nearest' });
    }
  }

  var cmdkHideTimer = 0;

  function openCmdk() {
    ensureCmdk();
    setDrawerOpen(false);
    window.clearTimeout(cmdkHideTimer);
    cmdkEl.hidden = false;
    cmdkInput.value = '';
    cmdkIndex = 0;
    renderCmdk('');
    window.requestAnimationFrame(function () {
      cmdkEl.classList.add('is-open');
      cmdkInput.focus();
    });
  }

  function closeCmdk() {
    if (!cmdkEl || cmdkEl.hidden) return;
    cmdkEl.classList.remove('is-open');
    window.clearTimeout(cmdkHideTimer);
    cmdkHideTimer = window.setTimeout(function () {
      if (cmdkEl && !cmdkEl.classList.contains('is-open')) cmdkEl.hidden = true;
    }, 200);
  }

  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('#docsSearchBtn')) {
      e.preventDefault();
      openCmdk();
    }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdkEl && !cmdkEl.hidden) closeCmdk();
      else openCmdk();
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !document.activeElement.isContentEditable) {
        e.preventDefault();
        openCmdk();
      }
    } else if (e.key === 'Escape') {
      closeCmdk();
      setDrawerOpen(false);
    }
  });

  /* ------------------------------------ 7. 悬停预取 + LRU 缓存 + PJAX 软导航 */
  function isInternalDocHref(href) {
    if (!href || href.charAt(0) === '#' || /^https?:|^mailto:|^javascript:/i.test(href)) return false;
    if (href.indexOf('../') === 0 || href.indexOf('/') === 0) return false;
    var clean = href.split('#')[0].split('?')[0];
    return clean === 'index.html' || /^novel-[a-z0-9-]+\.html$/.test(clean);
  }

  function resolveDocUrl(href) {
    return new URL(href, location.href);
  }

  function cacheKeyFor(url) {
    return url.origin + url.pathname;
  }

  function parseHtmlPayload(htmlText) {
    var parser = new DOMParser();
    var parsed = parser.parseFromString(htmlText, 'text/html');
    var article = parsed.querySelector('article.doc');
    if (!article) return null;
    var crumb = parsed.querySelector('.docs__crumb');
    return {
      title: parsed.title || document.title,
      crumbHtml: crumb ? crumb.innerHTML : '',
      articleHtml: article.innerHTML
    };
  }

  function fetchDocPayload(url) {
    var key = cacheKeyFor(url);
    if (pageCache.has(key)) return Promise.resolve(pageCache.get(key));
    if (inflight.has(key)) return inflight.get(key);

    var p = fetch(url.href, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (html) {
        var payload = parseHtmlPayload(html);
        if (!payload) throw new Error('Missing article.doc');
        if (pageCache.size >= 26) {
          var oldest = pageCache.keys().next().value;
          pageCache.delete(oldest);
        }
        pageCache.set(key, payload);
        return payload;
      })
      .finally(function () {
        inflight.delete(key);
      });

    inflight.set(key, p);
    return p;
  }

  function seedCurrentPageCache() {
    if (!CAN_PJAX) return;
    var article = document.querySelector('article.doc');
    if (!article) return;
    var key = cacheKeyFor(new URL(location.href));
    if (!pageCache.has(key)) {
      pageCache.set(key, {
        title: document.title,
        crumbHtml: crumbEl ? crumbEl.innerHTML : '',
        articleHtml: article.innerHTML
      });
    }
  }

  function setProgress(state) {
    if (!progressEl) return;
    progressEl.classList.remove('is-loading', 'is-done');
    if (state === 'loading') progressEl.classList.add('is-loading');
    else if (state === 'done') progressEl.classList.add('is-done');
  }

  function applyPayload(url, payload, pushHistory) {
    var oldArticle = mainEl ? mainEl.querySelector('article.doc') : null;
    if (!oldArticle) {
      location.href = url.href;
      return;
    }

    document.title = payload.title;
    if (crumbEl && payload.crumbHtml) crumbEl.innerHTML = payload.crumbHtml;

    var nextArticle = document.createElement('article');
    nextArticle.className = 'doc is-entering';
    nextArticle.innerHTML = payload.articleHtml;
    // 在离屏节点上完成表格包裹与复制按钮注入，插入时只触发一次单帧布局
    enhanceArticle(nextArticle);
    oldArticle.replaceWith(nextArticle);
    renderedPathname = url.pathname;

    if (pushHistory) {
      history.pushState({ pjax: true }, payload.title, url.pathname + url.search + url.hash);
    }

    var key = getPageKey(url.pathname);
    syncSidebarActive(key);
    renderPager(key);
    renderToc();
    setDrawerOpen(false);

    if (url.hash) {
      var target = document.getElementById(safeDecodeHash(url.hash));
      if (target) {
        target.scrollIntoView({ behavior: 'auto' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function navigateTo(href, pushHistory) {
    var url = resolveDocUrl(href);
    var samePath = url.pathname === renderedPathname;
    if (samePath) {
      if (url.hash) {
        var anchor = document.getElementById(safeDecodeHash(url.hash));
        if (anchor) {
          if (pushHistory) history.pushState({ pjax: true }, document.title, url.pathname + url.search + url.hash);
          anchor.scrollIntoView({ behavior: 'smooth' });
          setDrawerOpen(false);
          return;
        }
      } else {
        if (pushHistory) history.pushState({ pjax: true }, document.title, url.pathname + url.search);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setDrawerOpen(false);
        return;
      }
    }

    var seq = ++navSeq;
    var cached = pageCache.get(cacheKeyFor(url));
    if (cached) {
      applyPayload(url, cached, pushHistory);
      return;
    }

    setProgress('loading');
    fetchDocPayload(url).then(function (payload) {
      if (seq !== navSeq) return;
      applyPayload(url, payload, pushHistory);
      setProgress('done');
    }).catch(function () {
      if (seq !== navSeq) return;
      setProgress('done');
      location.href = url.href;
    });
  }

  if (CAN_PJAX) {
    // 悬停或键盘聚焦链接时立即后台预取，点击直接 0ms 命中内存缓存
    var prefetchFromEvent = function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href');
      if (!isInternalDocHref(href)) return;
      fetchDocPayload(resolveDocUrl(href)).catch(function () {});
    };
    document.addEventListener('pointerenter', prefetchFromEvent, true);
    document.addEventListener('focusin', prefetchFromEvent, true);

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.target || a.hasAttribute('download')) return;
      var href = a.getAttribute('href');
      if (!isInternalDocHref(href)) return;
      e.preventDefault();
      navigateTo(href, true);
    });

    window.addEventListener('popstate', function () {
      navigateTo(location.href, false);
    });
  }

  /* ---------------------------------------------- 7b. 文档页鼠标跟随泛光 */
  var canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (canHover && !reduceMotion) {
    var activeSpot = null;
    var spotRaf = 0;
    var sx = 0;
    var sy = 0;

    function paintDocSpot() {
      spotRaf = 0;
      if (!activeSpot) return;
      var rect = activeSpot.getBoundingClientRect();
      activeSpot.style.setProperty('--mx', (sx - rect.left).toFixed(1) + 'px');
      activeSpot.style.setProperty('--my', (sy - rect.top).toFixed(1) + 'px');
      activeSpot.style.setProperty('--spot-alpha', '1');
    }

    document.addEventListener('pointermove', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.spotlight') : null;
      if (activeSpot && activeSpot !== el) activeSpot.style.setProperty('--spot-alpha', '0');
      activeSpot = el;
      if (!el) return;
      sx = e.clientX;
      sy = e.clientY;
      if (!spotRaf) spotRaf = window.requestAnimationFrame(paintDocSpot);
    }, { passive: true });

    document.addEventListener('pointerleave', function () {
      if (activeSpot) {
        activeSpot.style.setProperty('--spot-alpha', '0');
        activeSpot = null;
      }
    });
  }

  /* -------------------------------------------------------------- 8. 初始化 */
  seedCurrentPageCache();
  buildSidebar();
  var initKey = currentKey();
  syncSidebarActive(initKey);
  renderPager(initKey);
  enhanceArticle();
  renderToc();
  var initDoc = document.querySelector('article.doc');
  if (initDoc && !reduceMotion) initDoc.classList.add('is-entering');
})();
