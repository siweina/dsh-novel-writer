/* ============================================================================
   dsh-novel-writer 宣传主页 · 高性能交互脚本（零依赖 / 零重排）
   包含：双层跟随鼠标泛光、微软商店风格悬停展开浮卡、点击无缝放大切入技术文档
   ========================================================================== */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var isHttp = location.protocol === 'http:' || location.protocol === 'https:';

  /* ------------------------------------------------ 0. 跨页悬停预取（HTTP/HTTPS） */
  var prefetched = Object.create(null);
  function prefetchUrl(href) {
    if (!isHttp || !href || prefetched[href]) return;
    prefetched[href] = true;
    var link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href;
    document.head.appendChild(link);
  }

  if (isHttp) {
    if (HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
      var sr = document.createElement('script');
      sr.type = 'speculationrules';
      sr.textContent = JSON.stringify({
        prefetch: [{
          source: 'document',
          where: { href_matches: 'tools/*.html' },
          eagerness: 'moderate'
        }]
      });
      document.head.appendChild(sr);
    }
    document.addEventListener('pointerenter', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="tools/"]') : null;
      if (a) prefetchUrl(a.getAttribute('href'));
    }, true);
  }

  /* ------------------------------------------ 0b. 委托式 rAF 鼠标跟随泛光 */
  if (canHover && !reduceMotion) {
    var activeSpot = null;
    var spotRaf = 0;
    var lastX = 0;
    var lastY = 0;

    function paintSpot() {
      spotRaf = 0;
      if (!activeSpot) return;
      var rect = activeSpot.getBoundingClientRect();
      activeSpot.style.setProperty('--mx', (lastX - rect.left).toFixed(1) + 'px');
      activeSpot.style.setProperty('--my', (lastY - rect.top).toFixed(1) + 'px');
      activeSpot.style.setProperty('--spot-alpha', '1');
    }

    document.addEventListener('pointermove', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.spotlight') : null;
      if (activeSpot && activeSpot !== el) {
        activeSpot.style.setProperty('--spot-alpha', '0');
      }
      activeSpot = el;
      if (!el) return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!spotRaf) spotRaf = window.requestAnimationFrame(paintSpot);
    }, { passive: true });

    document.addEventListener('pointerleave', function () {
      if (activeSpot) {
        activeSpot.style.setProperty('--spot-alpha', '0');
        activeSpot = null;
      }
    });
  }

  /* ------------------------------------------ 1. 滚动进度条、顶栏吸顶与导航高亮 */
  var nav = document.getElementById('nav');
  var progressBar = document.getElementById('scrollProgressBar');
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav__link[href^="#"]'));
  var sections = [];
  var sectionTops = [];
  var maxScroll = 1;
  var scrollRaf = 0;

  for (var i = 0; i < navLinks.length; i++) {
    var sec = document.querySelector(navLinks[i].getAttribute('href'));
    if (sec) sections.push({ id: '#' + sec.id, el: sec });
  }

  function measureLayout() {
    maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    sectionTops = sections.map(function (s) {
      return { id: s.id, top: s.el.offsetTop };
    });
  }

  function paintScroll() {
    scrollRaf = 0;
    var y = window.scrollY || window.pageYOffset || 0;
    if (nav) nav.classList.toggle('is-stuck', y > 12);
    if (progressBar) {
      var ratio = Math.min(1, Math.max(0, y / maxScroll));
      progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }
    if (sectionTops.length) {
      var probe = y + 220;
      var activeId = '';
      for (var k = 0; k < sectionTops.length; k++) {
        if (sectionTops[k].top <= probe) activeId = sectionTops[k].id;
      }
      if (y >= maxScroll - 40) activeId = sectionTops[sectionTops.length - 1].id;
      for (var n = 0; n < navLinks.length; n++) {
        navLinks[n].classList.toggle('is-active', navLinks[n].getAttribute('href') === activeId);
      }
    }
  }

  measureLayout();
  paintScroll();

  window.addEventListener('scroll', function () {
    if (!scrollRaf) scrollRaf = window.requestAnimationFrame(paintScroll);
  }, { passive: true });
  window.addEventListener('resize', function () {
    measureLayout();
    paintScroll();
  }, { passive: true });
  window.addEventListener('load', function () {
    measureLayout();
    paintScroll();
  });

  /* -------------------------------------------------------- 2. 移动端导航抽屉 */
  var navToggle = document.getElementById('navToggle');
  var mobileNav = document.getElementById('mobileNav');
  function setMobileOpen(open) {
    if (!navToggle || !mobileNav) return;
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? '收起菜单' : '展开菜单');
    mobileNav.hidden = !open;
  }
  if (navToggle && mobileNav) {
    navToggle.addEventListener('click', function () {
      setMobileOpen(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    mobileNav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMobileOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !mobileNav.hidden) {
        setMobileOpen(false);
        navToggle.focus();
      }
    });
  }

  /* -------------------------------------------------------- 3. 轻量滚动入场 */
  var reveals = document.querySelectorAll('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    for (var r = 0; r < reveals.length; r++) reveals[r].classList.add('is-in');
  } else {
    var revIo = new IntersectionObserver(function (entries, observer) {
      for (var j = 0; j < entries.length; j++) {
        if (!entries[j].isIntersecting) continue;
        entries[j].target.classList.add('is-in');
        observer.unobserve(entries[j].target);
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    for (var m = 0; m < reveals.length; m++) revIo.observe(reveals[m]);
  }

  /* -------------------------------------------- 4. 首屏实时工作台场景切换器 */
  var STAGE_DATA = {
    style: {
      prompt: '续写《雨夜灯》第 12 章，怎么确认文风没漂移、节奏和原著一致？',
      badge: '本机测量 · 0 token',
      path: '开写包 → 场景分带自检 → 改稿台复测',
      result: '六维 μ±σ 精准定位 · 附 3 条原著锚段',
      steps: [
        { text: '动笔前一次装配上一章承接口、未回收伏笔、禁用词与同场景六维基线带', tool: 'novel_chapter_brief', href: 'tools/novel-chapter-brief.html' },
        { text: '成稿后按「对话文戏 / 动作冲突 / 叙事过渡」同带对照，定位偏离维度与情绪变化', tool: 'novel_style_check', href: 'tools/novel-style-check.html' },
        { text: '按严重度与改写代价输出带行号的待办清单，修改后三态复测是否回到基线带内', tool: 'novel_fix_plan', href: 'tools/novel-fix-plan.html' }
      ]
    },
    semantic: {
      prompt: '忘记“那盏没亮的灯”和某个意象之前埋在第几章，怎么不靠关键词搜出来？',
      badge: '24MB 本地 ONNX · 离线',
      path: '自然语言查询 → 128 维向量检索 → 原文定位',
      result: '无关键词也可命中 · 正文绝不上传',
      steps: [
        { text: '调用随包分发的 bge-small-zh-v1.5 量化模型，在本地 CPU 计算语义向量', tool: 'novel_semantic_search', href: 'tools/novel-semantic-search.html' },
        { text: '向量索引持久化于 .novel-writer/cache.sqlite（绝不存正文，随时可删重算）', tool: 'novel_style_report', href: 'tools/novel-style-report.html' },
        { text: '按语义相关度返回第02章 (0.619)、第01章 (0.593) 等精准段落位置', tool: 'novel_read', href: 'tools/novel-read.html' }
      ]
    },
    audit: {
      prompt: '连载几十章后担心人物 OOC、时间线打架、或者忘记回收旧伏笔怎么办？',
      badge: '三路审计 · 附原文引用',
      path: '设定五表 + 题材包 → 跨章连贯审计 → 严格对账',
      result: '每条告警带行号与原句 · 拒绝空泛评价',
      steps: [
        { text: '集中维护人物、地点、道具、时间线与世界观用语规范，联动 5 套内置与自定义题材包', tool: 'novel_settings', href: 'tools/novel-settings.html' },
        { text: '并行检测时间硬跳、人物缺场、OOC 情绪偏离与大纲走偏，每条结论均附原文引用', tool: 'novel_continuity_check', href: 'tools/novel-continuity-check.html' },
        { text: '通过伏笔结构视图追踪埋设距离与出场矩阵，并用对抗性审计复核 AI 证据真伪', tool: 'novel_plot', href: 'tools/novel-plot.html' }
      ]
    }
  };

  var stageTabsWrap = document.getElementById('stageTablist');
  var stageIndicator = document.getElementById('stageIndicator');
  var stageTabs = stageTabsWrap ? Array.prototype.slice.call(stageTabsWrap.querySelectorAll('.stage-tab')) : [];
  var stagePrompt = document.getElementById('stagePromptText');
  var stageBadge = document.getElementById('stageStatusText');
  var stageSteps = document.getElementById('stageStepsList');
  var stagePath = document.getElementById('stageMetricPath');
  var stageResult = document.getElementById('stageMetricResult');

  function moveStageIndicator(tab) {
    if (!stageIndicator || !tab) return;
    stageIndicator.style.width = tab.offsetWidth + 'px';
    stageIndicator.style.transform = 'translateX(' + (tab.offsetLeft - 3) + 'px)';
  }

  function renderStage(key) {
    var d = STAGE_DATA[key];
    if (!d || !stageSteps) return;
    for (var t = 0; t < stageTabs.length; t++) {
      var active = stageTabs[t].getAttribute('data-scenario') === key;
      stageTabs[t].classList.toggle('is-active', active);
      stageTabs[t].setAttribute('aria-selected', String(active));
      if (active) moveStageIndicator(stageTabs[t]);
    }
    if (stagePrompt) stagePrompt.textContent = d.prompt;
    if (stageBadge) stageBadge.textContent = d.badge;
    if (stagePath) stagePath.textContent = d.path;
    if (stageResult) stageResult.textContent = d.result;

    var frag = document.createDocumentFragment();
    for (var s = 0; s < d.steps.length; s++) {
      var st = d.steps[s];
      var li = document.createElement('li');
      li.className = 'stage-step';
      li.style.animationDelay = (s * 55) + 'ms';
      li.innerHTML =
        '<span class="stage-step__check" aria-hidden="true">✓</span>' +
        '<span class="stage-step__text">' + st.text + '</span>' +
        '<a class="stage-step__code" href="' + st.href + '">' + st.tool + '</a>';
      frag.appendChild(li);
    }
    stageSteps.innerHTML = '';
    stageSteps.appendChild(frag);
  }

  if (stageTabs.length) {
    for (var stIdx = 0; stIdx < stageTabs.length; stIdx++) {
      (function (tab) {
        tab.addEventListener('click', function () {
          renderStage(tab.getAttribute('data-scenario'));
        });
      })(stageTabs[stIdx]);
    }
    renderStage('style');
    window.addEventListener('resize', function () {
      for (var x = 0; x < stageTabs.length; x++) {
        if (stageTabs[x].classList.contains('is-active')) {
          moveStageIndicator(stageTabs[x]);
          break;
        }
      }
    }, { passive: true });
  }

  /* -------------------------------------------- 5. 四阶段写作闭环（柔和过渡） */
  var LOOP_STEPS = [
    {
      badge: '阶段 01 / 04 · 开写前',
      heading: '一次调用装配开写材料，从结构上消除漏读',
      text: '续写前不再东翻西找设定文档。开写包把上一章结尾原文（承接口）、未回收伏笔及埋设距离、应出场人物卡、世界观禁用词、必用词表与原著六维基线一次性装好。',
      points: [
        '自动识别对话文戏 / 动作冲突 / 叙事过渡场景基线带',
        '支持按书自定义「标杆章节范围」，防止基线跟着 AI 漂移',
        '只读装配，材料缺失时明确降级说明，绝不静默跳过'
      ],
      cardTitle: '01_chapter_brief.json',
      cardState: '只读装配',
      rows: [
        { k: '承接口与上一章钩子', v: '自动提取' },
        { k: '未回收伏笔 + 禁用清单', v: '硬约束注入' },
        { k: '六维基线与原著锚段', v: '分场景对照' }
      ],
      docs: [
        { name: 'novel_chapter_brief', href: 'tools/novel-chapter-brief.html' },
        { name: 'novel_lexicon', href: 'tools/novel-lexicon.html' }
      ]
    },
    {
      badge: '阶段 02 / 04 · 写作中',
      heading: '逐段镜像确认与规范落盘，正式正文零污染',
      text: '实时聊天写作模式下，草稿镜像把正在写的段落只追加到独立目录，到达字数阈值再停下来等你确认；定稿落盘时顺带执行写后轻量核对，只告警不阻断保存。',
      points: [
        '草稿镜像与正式章节目录硬隔离，绝不污染字数与风格基线',
        '自动递增或显式指定章号，可选附带 plan 子句兑现核对',
        '5 套工具场景预设按需裁剪上下文，降低每轮 AI token 占用'
      ],
      cardTitle: '02_draft_and_save.log',
      cardState: '安全落盘',
      rows: [
        { k: '草稿独立目录隔离', v: '.novel-writer/drafts' },
        { k: '字数阈值自动停顿确认', v: '100~5000 字可调' },
        { k: '写后 4 项轻量告警', v: '不阻断保存' }
      ],
      docs: [
        { name: 'novel_draft', href: 'tools/novel-draft.html' },
        { name: 'novel_new_chapter', href: 'tools/novel-new-chapter.html' }
      ]
    },
    {
      badge: '阶段 03 / 04 · 改稿时',
      heading: '把量化偏差翻译为按优先级排好序的待办清单',
      text: '风格自检定位差异，改稿台把偏差、AI 套话、原地打转与大纲漏写统一转化为带行号的待办，只给改写方向不代写正文，改完一键复测三态结论。',
      points: [
        '按严重度降序、改写代价升序、行号升序四级确定性排序',
        '支持对抗性审计：严格对账 8 条机器契约并复核独立 AI 证据真伪',
        'verify 三态复测：已回到带内 / 仍偏离 / 新增偏离一目了然'
      ],
      cardTitle: '03_fix_plan_verify.json',
      cardState: '三态复测',
      rows: [
        { k: '待办定位精度', v: '段落行号 + 原文节选' },
        { k: 'AI 套话与句式节奏检测', v: '题材包自动豁免' },
        { k: '改写方向边界', v: '不生成正文句子' }
      ],
      docs: [
        { name: 'novel_style_check', href: 'tools/novel-style-check.html' },
        { name: 'novel_fix_plan', href: 'tools/novel-fix-plan.html' }
      ]
    },
    {
      badge: '阶段 04 / 04 · 沉淀维护',
      heading: '跨章连贯审计、本地缓存自愈与安全排障',
      text: '长篇连载最怕前文忘了后文。三路连贯审计与伏笔结构视图守住全书一致性；出错时生成只含元数据的诊断报告，零正文泄露，可直接贴进 issue。',
      points: [
        '衔接 / OOC / 大纲走偏三路并行，外加伏笔生命周期与出场矩阵',
        'WAL 模式 SQLite 派生缓存仅存指标与向量，随时可删重算',
        '按书删除先预览后进回收站，支持一键原样恢复不覆盖新文件'
      ],
      cardTitle: '04_continuity_audit.report',
      cardState: '全书守护',
      rows: [
        { k: '伏笔与人物出场图谱', v: 'action: graph' },
        { k: '脱敏分享诊断包', v: '零正文元数据' },
        { k: '按书删除与回收站', v: '12 处位置同步清理' }
      ],
      docs: [
        { name: 'novel_continuity_check', href: 'tools/novel-continuity-check.html' },
        { name: 'novel_diagnose', href: 'tools/novel-diagnose.html' }
      ]
    }
  ];

  var loopBtns = Array.prototype.slice.call(document.querySelectorAll('.loop-step'));
  var loopDetail = document.getElementById('loopDetail');
  var loopBadge = document.getElementById('loopBadge');
  var loopHeading = document.getElementById('loopHeading');
  var loopText = document.getElementById('loopText');
  var loopPoints = document.getElementById('loopPoints');
  var loopDocs = document.getElementById('loopDocs');
  var loopCardTitle = document.getElementById('loopCardTitle');
  var loopCardState = document.getElementById('loopCardState');
  var loopCardBody = document.getElementById('loopCardBody');
  var loopSwitchTimer = 0;

  function applyLoopContent(idx) {
    var item = LOOP_STEPS[idx];
    if (!item) return;
    if (loopBadge) loopBadge.textContent = item.badge;
    if (loopHeading) loopHeading.textContent = item.heading;
    if (loopText) loopText.textContent = item.text;
    if (loopPoints) {
      loopPoints.innerHTML = item.points.map(function (p) { return '<li>' + p + '</li>'; }).join('');
    }
    if (loopDocs) {
      loopDocs.innerHTML = item.docs.map(function (d) {
        return '<a class="loop__doc-link" href="' + d.href + '">' + d.name + ' →</a>';
      }).join('');
    }
    if (loopCardTitle) loopCardTitle.textContent = item.cardTitle;
    if (loopCardState) loopCardState.textContent = item.cardState;
    if (loopCardBody) {
      loopCardBody.innerHTML = item.rows.map(function (r, i) {
        return '<div class="loop__row" style="animation-delay:' + (i * 55) + 'ms">' +
          '<span class="loop__row-k">' + r.k + '</span>' +
          '<span class="loop__row-v">' + r.v + '</span></div>';
      }).join('');
    }
  }

  function selectLoop(idx, animate) {
    for (var b = 0; b < loopBtns.length; b++) {
      var active = b === idx;
      loopBtns[b].classList.toggle('is-active', active);
      loopBtns[b].setAttribute('aria-selected', String(active));
    }
    window.clearTimeout(loopSwitchTimer);
    if (animate && loopDetail && !reduceMotion) {
      loopDetail.classList.add('is-switching');
      loopSwitchTimer = window.setTimeout(function () {
        applyLoopContent(idx);
        loopDetail.classList.remove('is-switching');
      }, 130);
    } else {
      applyLoopContent(idx);
    }
  }

  if (loopBtns.length) {
    for (var li = 0; li < loopBtns.length; li++) {
      (function (idx) {
        loopBtns[idx].addEventListener('click', function () { selectLoop(idx, true); });
      })(li);
    }
    selectLoop(0, false);
  }

  /* ------------------------------------ 6. 微软商店风格悬停展开浮卡 + 无缝转场 */
  var filterBar = document.getElementById('capFilters');
  var capCards = Array.prototype.slice.call(document.querySelectorAll('.cap-card'));
  var flyout = document.getElementById('capFlyout');
  var flyoutBackdrop = document.getElementById('capFlyoutBackdrop');
  var flyoutIcon = document.getElementById('flyoutIcon');
  var flyoutTitle = document.getElementById('flyoutTitle');
  var flyoutGroup = document.getElementById('flyoutGroup');
  var flyoutTool = document.getElementById('flyoutTool');
  var flyoutCta = document.getElementById('flyoutCta');
  var flyoutClose = document.getElementById('flyoutClose');
  var flyoutSummary = document.getElementById('flyoutSummary');
  var flyoutBody = document.getElementById('flyoutBody');

  var pageMorph = document.getElementById('pageMorph');
  var morphCrumb = document.getElementById('morphCrumb');
  var morphIcon = document.getElementById('morphIcon');
  var morphTitle = document.getElementById('morphTitle');
  var morphSub = document.getElementById('morphSub');

  var flyoutSourceCard = null;
  var flyoutOpenTimer = 0;
  var flyoutCloseTimer = 0;
  var flyoutIsModal = false;
  var morphNavTimer = 0;

  function extractCardMeta(card) {
    var docLink = card.querySelector('.cap-card__doc');
    var href = docLink ? docLink.getAttribute('href') : 'tools/index.html';
    var title = docLink ? docLink.textContent.trim() : '';
    var fileBase = (href || '').split('/').pop().replace(/\.html$/i, '');
    var toolName = fileBase ? fileBase.replace(/-/g, '_') : 'dsh_novel_writer';
    var groupEl = card.querySelector('.cap-card__group');
    var summaryEl = card.querySelector('.cap-card__summary');
    var iconEl = card.querySelector('.cap-card__icon');
    var detailsEl = card.querySelector('.cap-card__details');
    return {
      href: href,
      title: title,
      toolName: toolName,
      group: groupEl ? groupEl.textContent.trim() : '',
      summary: summaryEl ? summaryEl.textContent.trim() : '',
      iconHtml: iconEl ? iconEl.innerHTML : '',
      detailsHtml: detailsEl ? detailsEl.innerHTML : ''
    };
  }

  function closeFlyoutImmediate() {
    window.clearTimeout(flyoutOpenTimer);
    window.clearTimeout(flyoutCloseTimer);
    if (flyoutSourceCard) {
      flyoutSourceCard.classList.remove('is-peek-source');
      var tBtn = flyoutSourceCard.querySelector('.cap-card__toggle');
      if (tBtn) tBtn.setAttribute('aria-expanded', 'false');
    }
    flyoutSourceCard = null;
    flyoutIsModal = false;
    if (flyout) {
      flyout.classList.remove('is-open', 'is-modal', 'is-gliding');
      flyout.setAttribute('aria-hidden', 'true');
      flyout.style.setProperty('--spot-alpha', '0');
    }
    if (flyoutBackdrop) flyoutBackdrop.classList.remove('is-open');
  }

  function scheduleCloseFlyout(delay) {
    if (flyoutIsModal) return;
    window.clearTimeout(flyoutOpenTimer);
    window.clearTimeout(flyoutCloseTimer);
    flyoutCloseTimer = window.setTimeout(closeFlyoutImmediate, delay == null ? 130 : delay);
  }

  function positionFlyout(card, asModal) {
    if (!flyout) return;
    var vw = window.innerWidth || document.documentElement.clientWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var margin = 16;
    var w = asModal ? Math.min(460, vw - margin * 2) : Math.min(440, Math.max(card.offsetWidth + 56, 380), vw - margin * 2);
    flyout.style.width = w + 'px';

    if (asModal) {
      flyout.style.left = Math.round((vw - w) / 2) + 'px';
      flyout.style.top = Math.round(Math.max(72, (vh - 460) / 2)) + 'px';
      flyout.style.transformOrigin = 'center center';
      return;
    }

    var r = card.getBoundingClientRect();
    var estH = Math.min(470, vh - 92);
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;

    var left = Math.round(cx - w / 2);
    left = Math.max(margin, Math.min(left, vw - w - margin));

    var top = Math.round(r.top - 16);
    if (top + estH > vh - margin) {
      top = Math.round(r.bottom - estH + 16);
    }
    top = Math.max(74, Math.min(top, vh - estH - margin));

    var originX = Math.max(12, Math.min(w - 12, Math.round(cx - left)));
    var originY = Math.max(12, Math.min(estH - 12, Math.round(cy - top)));
    flyout.style.left = left + 'px';
    flyout.style.top = top + 'px';
    flyout.style.transformOrigin = originX + 'px ' + originY + 'px';
  }

  function openFlyoutForCard(card, asModal) {
    if (!flyout || !card) return;
    window.clearTimeout(flyoutCloseTimer);
    var meta = extractCardMeta(card);
    prefetchUrl(meta.href);

    if (flyoutSourceCard && flyoutSourceCard !== card) {
      flyoutSourceCard.classList.remove('is-peek-source');
      var prevBtn = flyoutSourceCard.querySelector('.cap-card__toggle');
      if (prevBtn) prevBtn.setAttribute('aria-expanded', 'false');
    }

    flyoutSourceCard = card;
    flyoutIsModal = Boolean(asModal);
    card.classList.add('is-peek-source');
    var curBtn = card.querySelector('.cap-card__toggle');
    if (curBtn) curBtn.setAttribute('aria-expanded', 'true');

    if (flyoutIcon) flyoutIcon.innerHTML = meta.iconHtml;
    if (flyoutTitle) flyoutTitle.textContent = meta.title;
    if (flyoutGroup) flyoutGroup.textContent = meta.group;
    if (flyoutTool) flyoutTool.textContent = meta.toolName;
    if (flyoutCta) flyoutCta.setAttribute('href', meta.href);
    if (flyoutSummary) flyoutSummary.textContent = meta.summary;
    if (flyoutBody) {
      flyoutBody.innerHTML = meta.detailsHtml;
      flyoutBody.scrollTop = 0;
    }

    var wasOpen = flyout.classList.contains('is-open');
    flyout.classList.toggle('is-gliding', wasOpen && !flyoutIsModal);
    flyout.classList.toggle('is-modal', flyoutIsModal);
    if (flyoutBackdrop) flyoutBackdrop.classList.toggle('is-open', flyoutIsModal);

    positionFlyout(card, flyoutIsModal);
    flyout.setAttribute('aria-hidden', 'false');
    flyout.classList.add('is-open');
    if (flyoutIsModal && flyoutClose) {
      window.requestAnimationFrame(function () {
        try { flyoutClose.focus({ preventScroll: true }); } catch (e) {}
      });
    }
  }

  function launchDocMorph(sourceEl, card, href) {
    if (!href) return;
    if (reduceMotion || !pageMorph || !sourceEl) {
      window.location.href = href;
      return;
    }

    var meta = card ? extractCardMeta(card) : {
      title: '技术文档',
      toolName: (href.split('/').pop() || '').replace(/\.html$/i, '').replace(/-/g, '_') || 'docs',
      iconHtml: ''
    };
    var rect = sourceEl.getBoundingClientRect();

    closeFlyoutImmediate();

    if (morphCrumb) morphCrumb.textContent = '技术文档 / ' + meta.toolName;
    if (morphIcon) morphIcon.innerHTML = meta.iconHtml || '';
    if (morphTitle) morphTitle.textContent = meta.toolName;
    if (morphSub) morphSub.textContent = meta.title ? meta.title + ' · 正在切入技术文档…' : '正在切入技术文档…';

    var vw = window.innerWidth || document.documentElement.clientWidth || 1;
    var vh = window.innerHeight || document.documentElement.clientHeight || 1;
    var topPx = Math.max(0, Math.round(rect.top));
    var rightPx = Math.max(0, Math.round(vw - rect.right));
    var bottomPx = Math.max(0, Math.round(vh - rect.bottom));
    var leftPx = Math.max(0, Math.round(rect.left));

    pageMorph.classList.remove('is-expanding');
    pageMorph.hidden = false;
    pageMorph.style.clipPath = 'inset(' + topPx + 'px ' + rightPx + 'px ' + bottomPx + 'px ' + leftPx + 'px round 20px)';
    pageMorph.style.opacity = '0.96';

    // 纯 GPU clip-path 由卡片圆角矩形液态展开至全屏（零逐帧布局重排）
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        pageMorph.classList.add('is-expanding');
        pageMorph.style.clipPath = 'inset(0px 0px 0px 0px round 0px)';
        pageMorph.style.opacity = '1';
      });
    });

    window.clearTimeout(morphNavTimer);
    morphNavTimer = window.setTimeout(function () {
      window.location.href = href;
    }, 230);
  }

  // 防止从文档页按浏览器返回（bfcache）时转场壳停留在屏幕上
  window.addEventListener('pageshow', function () {
    window.clearTimeout(morphNavTimer);
    if (pageMorph) {
      pageMorph.classList.remove('is-expanding');
      pageMorph.hidden = true;
      pageMorph.style.opacity = '0';
    }
    closeFlyoutImmediate();
  });

  if (capCards.length && flyout) {
    for (var ci = 0; ci < capCards.length; ci++) {
      (function (card) {
        var meta = extractCardMeta(card);
        if (canHover) {
          card.addEventListener('pointerenter', function () {
            if (flyoutIsModal || window.innerWidth <= 900) return;
            prefetchUrl(meta.href);
            window.clearTimeout(flyoutCloseTimer);
            window.clearTimeout(flyoutOpenTimer);
            // 如果浮卡已在展示相邻卡片，切换延迟更短，保持微软商店的连贯手感
            var dwell = flyout.classList.contains('is-open') ? 105 : 210;
            flyoutOpenTimer = window.setTimeout(function () {
              openFlyoutForCard(card, false);
            }, dwell);
          });
          card.addEventListener('pointerleave', function () {
            scheduleCloseFlyout(130);
          });
        }

        // 点击卡片或卡片内文档链接：无缝放大切入对应技术文档；点击「预览详情」按钮进入居中浮卡模态
        card.addEventListener('click', function (e) {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          var toggleBtn = e.target.closest('.cap-card__toggle');
          if (toggleBtn) {
            e.preventDefault();
            e.stopPropagation();
            if (flyoutSourceCard === card && flyout.classList.contains('is-open')) {
              closeFlyoutImmediate();
            } else {
              openFlyoutForCard(card, true);
            }
            return;
          }
          e.preventDefault();
          launchDocMorph(card, card, meta.href);
        });
      })(capCards[ci]);
    }

    flyout.addEventListener('pointerenter', function () {
      window.clearTimeout(flyoutCloseTimer);
    });
    flyout.addEventListener('pointerleave', function () {
      scheduleCloseFlyout(120);
    });
    flyout.addEventListener('click', function (e) {
      if (e.target.closest('#flyoutClose')) {
        e.preventDefault();
        closeFlyoutImmediate();
        return;
      }
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var href = flyoutCta ? flyoutCta.getAttribute('href') : '';
      if (!href) return;
      e.preventDefault();
      launchDocMorph(flyout, flyoutSourceCard, href);
    });

    if (flyoutBackdrop) {
      flyoutBackdrop.addEventListener('click', closeFlyoutImmediate);
    }
    if (flyoutClose) {
      flyoutClose.addEventListener('click', function (e) {
        e.stopPropagation();
        closeFlyoutImmediate();
      });
    }
    window.addEventListener('scroll', function () {
      if (!flyoutIsModal && flyout.classList.contains('is-open')) closeFlyoutImmediate();
    }, { passive: true });
    window.addEventListener('resize', closeFlyoutImmediate, { passive: true });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && flyout.classList.contains('is-open')) {
        var back = flyoutSourceCard;
        closeFlyoutImmediate();
        if (back) {
          var focusTarget = back.querySelector('.cap-card__doc');
          if (focusTarget) focusTarget.focus();
        }
      }
    });
  }

  /* 能力分类筛选（带柔滑入场动画） */
  if (filterBar && capCards.length) {
    var filterPills = Array.prototype.slice.call(filterBar.querySelectorAll('.filter-pill'));
    filterBar.addEventListener('click', function (e) {
      var pill = e.target.closest('.filter-pill');
      if (!pill) return;
      closeFlyoutImmediate();
      var cat = pill.getAttribute('data-cat');
      for (var p = 0; p < filterPills.length; p++) {
        var on = filterPills[p] === pill;
        filterPills[p].classList.toggle('is-active', on);
        filterPills[p].setAttribute('aria-pressed', String(on));
      }
      var shownIdx = 0;
      for (var c = 0; c < capCards.length; c++) {
        var show = cat === 'all' || capCards[c].getAttribute('data-cat') === cat;
        capCards[c].hidden = !show;
        capCards[c].classList.remove('is-filtering-in');
        if (show && !reduceMotion) {
          capCards[c].style.animationDelay = Math.min(shownIdx * 28, 180) + 'ms';
          capCards[c].classList.add('is-filtering-in');
          shownIdx++;
        }
      }
      measureLayout();
    });
  }

  /* -------------------------------------------- 7. 12 维氛围光谱预设切换 */
  var VIBE_PRESETS = {
    rain: [0.82, 0.61, 0.18, 0.12, 0.44, 0.55, 0.73, 0.30, 0.09, 0.67, 0.38, 0.14],
    action: [0.22, 0.41, 0.14, 0.06, 0.35, 0.48, 0.39, 0.89, 0.15, 0.28, 0.24, 0.08],
    cozy: [0.05, 0.11, 0.86, 0.78, 0.19, 0.04, 0.12, 0.25, 0.34, 0.16, 0.62, 0.29]
  };
  var vibeWrap = document.getElementById('vibePresets');
  var vibeItems = Array.prototype.slice.call(document.querySelectorAll('#vibeAxes li'));
  if (vibeWrap && vibeItems.length === 12) {
    var vibeBtns = Array.prototype.slice.call(vibeWrap.querySelectorAll('.filter-pill'));
    vibeWrap.addEventListener('click', function (e) {
      var btn = e.target.closest('.filter-pill');
      if (!btn) return;
      var vals = VIBE_PRESETS[btn.getAttribute('data-vibe')];
      if (!vals) return;
      for (var vb = 0; vb < vibeBtns.length; vb++) {
        var on = vibeBtns[vb] === btn;
        vibeBtns[vb].classList.toggle('is-active', on);
        vibeBtns[vb].setAttribute('aria-pressed', String(on));
      }
      for (var vi = 0; vi < vibeItems.length; vi++) {
        var v = vals[vi];
        vibeItems[vi].style.setProperty('--v', String(v));
        var valEl = vibeItems[vi].querySelector('.axes__val');
        if (valEl) valEl.textContent = v.toFixed(2);
      }
    });
  }

  /* -------------------------------------------- 8. 安装方式分页（滑动指示条） */
  var installTabsWrap = document.getElementById('installTabs');
  var installIndicator = document.getElementById('installIndicator');
  var installTabs = Array.prototype.slice.call(document.querySelectorAll('.tabs .tab'));
  var installPanels = Array.prototype.slice.call(document.querySelectorAll('.panels .panel'));

  function moveInstallIndicator(tab) {
    if (!installIndicator || !tab || !installTabsWrap) return;
    // 窄屏换行时隐藏滑动条、回退按钮底色高亮
    var wrapped = installTabs.length > 1 && installTabs[installTabs.length - 1].offsetTop > installTabs[0].offsetTop + 6;
    installTabsWrap.classList.toggle('tabs--no-indicator', wrapped);
    installIndicator.style.display = wrapped ? 'none' : '';
    if (!wrapped) {
      installIndicator.style.width = tab.offsetWidth + 'px';
      installIndicator.style.transform = 'translateX(' + (tab.offsetLeft - 4) + 'px)';
    }
  }

  for (var it = 0; it < installTabs.length; it++) {
    (function (tab) {
      tab.addEventListener('click', function () {
        var targetId = tab.getAttribute('data-tab');
        for (var a = 0; a < installTabs.length; a++) {
          var on = installTabs[a] === tab;
          installTabs[a].classList.toggle('is-active', on);
          installTabs[a].setAttribute('aria-selected', String(on));
        }
        for (var p = 0; p < installPanels.length; p++) {
          installPanels[p].classList.toggle('is-active', installPanels[p].id === targetId);
        }
        moveInstallIndicator(tab);
        measureLayout();
      });
    })(installTabs[it]);
  }
  if (installTabs.length) {
    moveInstallIndicator(installTabs[0]);
    window.addEventListener('resize', function () {
      for (var x = 0; x < installTabs.length; x++) {
        if (installTabs[x].classList.contains('is-active')) {
          moveInstallIndicator(installTabs[x]);
          break;
        }
      }
    }, { passive: true });
  }

  /* ---------------------------------------------------- 9. 剪贴板一键复制 */
  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 12.5 5 5L20 6.5"/></svg>';

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () {
        return legacyCopy(text);
      });
    }
    return Promise.resolve(legacyCopy(text));
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.copy') : null;
    if (!btn || btn.dataset.busy === '1') return;
    e.preventDefault();
    var text = btn.getAttribute('data-copy');
    if (!text) {
      var box = btn.closest('.code');
      var pre = box ? box.querySelector('pre') : null;
      text = pre ? pre.innerText : '';
    }
    copyText(text).then(function (ok) {
      if (!ok) {
        var box = btn.closest('.code') || btn.closest('.hero__cmd');
        var pre = box ? box.querySelector('pre, code') : null;
        if (pre && window.getSelection) {
          var range = document.createRange();
          range.selectNodeContents(pre);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
        return;
      }
      btn.dataset.busy = '1';
      var orig = btn.innerHTML;
      var hasText = (btn.textContent || '').trim().length > 0;
      btn.classList.add('is-done');
      btn.innerHTML = hasText ? '已复制' : CHECK_SVG;
      window.setTimeout(function () {
        btn.classList.remove('is-done');
        btn.innerHTML = orig;
        btn.dataset.busy = '0';
      }, 1500);
    });
  });
})();
