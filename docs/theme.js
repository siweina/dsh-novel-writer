/* ============================================================================
   dsh-novel-writer · 共享双主题引擎（零依赖 / 零闪烁 / View Transitions 扩散）
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'nw-theme';
  var root = document.documentElement;
  var reduceMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var transitionSeq = 0;

  function getTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function updateMetaThemeColor(theme) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#090c14' : '#ffffff');
    }
  }

  function syncThemeUI(theme) {
    var isDark = theme === 'dark';
    var toggles = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < toggles.length; i++) {
      var btn = toggles[i];
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute('aria-label', isDark ? '切换为浅色模式' : '切换为深色模式');
      var label = btn.querySelector('[data-theme-label]');
      if (label) label.textContent = isDark ? '浅色' : '深色';
    }
    var indicators = document.querySelectorAll('[data-theme-name]');
    for (var j = 0; j < indicators.length; j++) {
      indicators[j].textContent = isDark ? '深色模式（深夜书房）' : '浅色模式（宣纸纯白）';
    }
    updateMetaThemeColor(theme);
  }

  function applyTheme(nextTheme) {
    root.setAttribute('data-theme', nextTheme);
    try {
      localStorage.setItem(STORAGE_KEY, nextTheme);
    } catch (e) {}
    syncThemeUI(nextTheme);
    try {
      window.dispatchEvent(new CustomEvent('nw:themechange', { detail: { theme: nextTheme } }));
    } catch (e) {}
  }

  function toggleTheme(event, triggerEl) {
    var nextTheme = getTheme() === 'dark' ? 'light' : 'dark';
    var reduced = reduceMotionQuery ? reduceMotionQuery.matches : false;
    var canTransition = typeof document.startViewTransition === 'function' && !reduced;

    if (!canTransition) {
      applyTheme(nextTheme);
      return;
    }

    var vw = window.innerWidth || root.clientWidth || 1;
    var vh = window.innerHeight || root.clientHeight || 1;
    var x = vw - 48;
    var y = 32;

    if (event && event.detail !== 0 && (event.clientX || event.clientY)) {
      x = event.clientX;
      y = event.clientY;
    } else if (triggerEl && triggerEl.getBoundingClientRect) {
      var rect = triggerEl.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    var xPct = (x / vw) * 100;
    var yPct = (y / vh) * 100;
    var endRadiusPx = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));
    var refDiag = Math.hypot(vw, vh) / Math.SQRT2;
    var endRadiusPct = (endRadiusPx / refDiag) * 100 + 4;

    var seq = ++transitionSeq;
    root.classList.add('theme-transitioning');

    var transition = document.startViewTransition(function () {
      applyTheme(nextTheme);
    });

    if (transition && transition.ready) {
      transition.ready
        .then(function () {
          root.animate(
            {
              clipPath: [
                'circle(0% at ' + xPct.toFixed(2) + '% ' + yPct.toFixed(2) + '%)',
                'circle(' + endRadiusPct.toFixed(2) + '% at ' + xPct.toFixed(2) + '% ' + yPct.toFixed(2) + '%)'
              ]
            },
            {
              duration: 520,
              easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
              fill: 'both',
              pseudoElement: '::view-transition-new(root)'
            }
          );
        })
        .catch(function () {});
    }

    if (transition && transition.finished) {
      transition.finished
        .then(function () {
          if (seq === transitionSeq) root.classList.remove('theme-transitioning');
        })
        .catch(function () {
          if (seq === transitionSeq) root.classList.remove('theme-transitioning');
        });
    } else {
      root.classList.remove('theme-transitioning');
    }
  }

  function init() {
    syncThemeUI(getTheme());
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-theme-toggle]') : null;
      if (!btn) return;
      e.preventDefault();
      toggleTheme(e, btn);
    });
    window.addEventListener('storage', function (e) {
      if (e.key === STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
        root.setAttribute('data-theme', e.newValue);
        syncThemeUI(e.newValue);
      }
    });
  }

  window.__nwTheme = {
    get: getTheme,
    set: applyTheme,
    toggle: toggleTheme,
    sync: function () { syncThemeUI(getTheme()); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
