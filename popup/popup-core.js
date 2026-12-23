// popup/popup-core.js - Shared Popup UI Utilities (Accent Anti-Flash, Range Fill, Custom Glass Select)

(function () {
  const root = (typeof window !== 'undefined') ? window : globalThis;
  root.ImmerseTL_Popup = root.ImmerseTL_Popup || {};

  function applyCachedUiAccent() {
    try {
      const cachedAccent = typeof localStorage !== 'undefined' ? localStorage.getItem('itl_ui_accent') : null;
      if (cachedAccent && typeof document !== 'undefined' && document.documentElement) {
        if (document.documentElement.dataset) {
          document.documentElement.dataset.accent = cachedAccent;
        } else if (typeof document.documentElement.setAttribute === 'function') {
          document.documentElement.setAttribute('data-accent', cachedAccent);
        }
      }
    } catch (e) {}
  }

  function normalizeUiAccent(accent) {
    const allowed = (typeof window !== 'undefined' && window.ImmerseTL_Common && Array.isArray(window.ImmerseTL_Common.UI_ACCENTS))
      ? window.ImmerseTL_Common.UI_ACCENTS
      : ['red', 'blue', 'pink', 'yellow', 'emerald', 'violet', 'cyan', 'mono'];
    return allowed.includes(accent) ? accent : 'red';
  }

  function updateRangeFill(slider) {
    if (!slider || !slider.style) return;
    const min = Number(slider.min || 0);
    const max = Number(slider.max || 100);
    const val = Number(slider.value || 0);
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    slider.style.background = `linear-gradient(to right, var(--accent, #ff3333) 0%, var(--accent, #ff3333) ${pct}%, rgba(255, 255, 255, 0.08) ${pct}%, rgba(255, 255, 255, 0.08) 100%)`;
  }

  function createCustomSelectManager() {
    const controllers = [];
    let globalListenersBound = false;
    let cachedLabelMap = null;

    const closeAll = (exceptWrap = null) => {
      controllers.forEach((ctrl) => {
        if (ctrl.wrap !== exceptWrap) {
          ctrl.wrap.classList.remove('open', 'open-up');
          if (ctrl.trigger && typeof ctrl.trigger.setAttribute === 'function') {
            ctrl.trigger.setAttribute('aria-expanded', 'false');
          }
          const grp = ctrl.wrap.closest ? ctrl.wrap.closest('.setting-group') : null;
          if (grp) grp.classList.remove('has-open-select');
        }
      });
    };

    const getLabelMap = () => {
      if (cachedLabelMap) return cachedLabelMap;
      cachedLabelMap = new Map();
      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        const labels = document.querySelectorAll('label[for]');
        if (labels && typeof labels.forEach === 'function') {
          labels.forEach((lbl) => {
            const forId = lbl && typeof lbl.getAttribute === 'function' ? lbl.getAttribute('for') : '';
            if (!forId) return;
            if (!cachedLabelMap.has(forId)) cachedLabelMap.set(forId, []);
            cachedLabelMap.get(forId).push(lbl);
          });
        }
      }
      return cachedLabelMap;
    };

    function refreshAll() {
      controllers.forEach((ctrl) => ctrl.sync());
    }

    function init(rootEl) {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      const scope = (rootEl && typeof rootEl.querySelectorAll === 'function') ? rootEl : document;
      const selects = scope.querySelectorAll('.select-wrapper > select');
      if (!selects || selects.length === 0) return;
      const labelMap = getLabelMap();

      selects.forEach((select) => {
        if (!select || select._itlEnhanced || !select.parentElement || select.hidden) return;
        select._itlEnhanced = true;
        select.classList.add('itl-native-select-hidden');
        select.tabIndex = -1;
        if (typeof select.setAttribute === 'function') select.setAttribute('aria-hidden', 'true');

        const wrap = document.createElement('div');
        wrap.className = 'itl-cs-wrap';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'itl-cs-trigger';
        if (typeof trigger.setAttribute === 'function') {
          trigger.setAttribute('aria-haspopup', 'listbox');
          trigger.setAttribute('aria-expanded', 'false');
        }

        const labelSpan = document.createElement('span');
        labelSpan.className = 'itl-cs-label';
        trigger.appendChild(labelSpan);

        const makeSvgPoly = (cls, pts, sw) => {
          const ns = 'http://www.w3.org/2000/svg';
          if (typeof document.createElementNS !== 'function') return document.createElement('span');
          const svg = document.createElementNS(ns, 'svg');
          svg.setAttribute('class', cls);
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('fill', 'none');
          svg.setAttribute('stroke', 'currentColor');
          svg.setAttribute('stroke-width', sw);
          svg.setAttribute('stroke-linecap', 'round');
          svg.setAttribute('stroke-linejoin', 'round');
          const poly = document.createElementNS(ns, 'polyline');
          poly.setAttribute('points', pts);
          svg.appendChild(poly);
          return svg;
        };

        const chevron = document.createElement('span');
        chevron.className = 'itl-cs-chevron-wrap';
        chevron.appendChild(makeSvgPoly('itl-cs-chevron', '6 9 12 15 18 9', '2'));
        trigger.appendChild(chevron);

        const menu = document.createElement('div');
        menu.className = 'itl-cs-menu';

        const clampWheel = (e) => {
          if (!menu || menu.scrollHeight <= menu.clientHeight) return;
          const step = Math.max(-44, Math.min(44, e.deltaY || 0));
          menu.scrollTop += step;
          if (typeof e.preventDefault === 'function') e.preventDefault();
          if (typeof e.stopPropagation === 'function') e.stopPropagation();
        };
        if (typeof menu.addEventListener === 'function') {
          menu.addEventListener('wheel', clampWheel, { passive: false });
        }

        const getEnabledOptions = () => Array.from(select.options || []).filter((o) => !o.hidden && !o.disabled);

        const selectByOffset = (delta, absoluteIdx) => {
          const opts = getEnabledOptions();
          if (opts.length === 0) return;
          const curIdx = opts.findIndex((o) => o.value === select.value);
          let nextIdx;
          if (typeof absoluteIdx === 'number') {
            nextIdx = Math.max(0, Math.min(opts.length - 1, absoluteIdx));
          } else {
            nextIdx = Math.max(0, Math.min(opts.length - 1, (curIdx < 0 ? 0 : curIdx) + delta));
          }
          const nextOpt = opts[nextIdx];
          if (nextOpt && select.value !== nextOpt.value) {
            select.value = nextOpt.value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
          sync(false);
          const selBtn = menu.querySelector ? menu.querySelector('.itl-cs-option.is-selected') : null;
          if (selBtn && typeof selBtn.scrollIntoView === 'function') {
            selBtn.scrollIntoView({ block: 'nearest' });
          }
        };

        const syncLabel = () => {
          const selectedOpt = select.options && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
          labelSpan.textContent = selectedOpt ? selectedOpt.textContent : '';
        };

        const sync = (forceMenu = false) => {
          syncLabel();
          if (forceMenu !== true && !wrap.classList.contains('open')) return;
          menu.textContent = '';

          const appendOptionBtn = (opt) => {
            if (opt.hidden) return;
            if (opt.dataset && opt.dataset.emptyHint === 'true') {
              const hint = document.createElement('div');
              hint.className = 'itl-cs-empty-hint';
              hint.textContent = opt.textContent;
              menu.appendChild(hint);
              return;
            }
            const isSelected = opt.value === select.value;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'itl-cs-option' + (isSelected ? ' is-selected' : '');
            const textSpan = document.createElement('span');
            textSpan.className = 'itl-cs-option-text';
            textSpan.textContent = opt.textContent;
            btn.appendChild(textSpan);
            if (isSelected) {
              const checkWrap = document.createElement('span');
              checkWrap.className = 'itl-cs-check-wrap';
              checkWrap.appendChild(makeSvgPoly('itl-cs-check', '20 6 9 17 4 12', '2.2'));
              btn.appendChild(checkWrap);
            }
            btn.disabled = Boolean(opt.disabled);
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (select.value !== opt.value || (select.id === 'fontColor' && opt.value === 'custom')) {
                select.value = opt.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
              }
              wrap.classList.remove('open', 'open-up');
              if (typeof trigger.setAttribute === 'function') trigger.setAttribute('aria-expanded', 'false');
              const pg = wrap.closest ? wrap.closest('.setting-group') : null;
              if (pg) pg.classList.remove('has-open-select');
              sync(false);
            });
            menu.appendChild(btn);
          };

          Array.from(select.children || []).forEach((node) => {
            if (node.tagName === 'OPTGROUP') {
              const visibleOpts = Array.from(node.children || []).filter((opt) => opt.tagName === 'OPTION' && !opt.hidden);
              if (visibleOpts.length === 0) return;
              const grp = document.createElement('div');
              grp.className = 'itl-cs-group-label' + (menu.children && menu.children.length > 0 ? ' has-divider' : '');
              grp.textContent = node.label || '';
              menu.appendChild(grp);
              visibleOpts.forEach((opt) => appendOptionBtn(opt));
            } else if (node.tagName === 'OPTION') {
              appendOptionBtn(node);
            }
          });
        };

        trigger.addEventListener('keydown', (e) => {
          if (!e) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            trigger.click();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            selectByOffset(1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectByOffset(-1);
          } else if (e.key === 'PageDown') {
            e.preventDefault();
            selectByOffset(5);
          } else if (e.key === 'PageUp') {
            e.preventDefault();
            selectByOffset(-5);
          } else if (e.key === 'Home') {
            e.preventDefault();
            selectByOffset(0, 0);
          } else if (e.key === 'End') {
            e.preventDefault();
            selectByOffset(0, getEnabledOptions().length - 1);
          } else if (e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
            const ch = e.key.toLowerCase();
            const opts = getEnabledOptions();
            const curIdx = opts.findIndex((o) => o.value === select.value);
            for (let i = 1; i <= opts.length; i++) {
              const idx = (curIdx + i) % opts.length;
              const clean = (opts[idx].textContent || '').replace(/^[^a-zA-Z0-9]+/, '').toLowerCase();
              if (clean.startsWith(ch)) {
                selectByOffset(0, idx);
                break;
              }
            }
          }
        });

        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !wrap.classList.contains('open');
          closeAll(willOpen ? wrap : null);
          const parentGroup = wrap.closest ? wrap.closest('.setting-group') : null;
          if (willOpen) {
            sync(true);
            const rect = trigger.getBoundingClientRect();
            const vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 600;
            if (rect && ((vh - rect.bottom) < 240 || rect.bottom > 340)) wrap.classList.add('open-up');
            else wrap.classList.remove('open-up');
            wrap.classList.add('open');
            if (typeof trigger.setAttribute === 'function') trigger.setAttribute('aria-expanded', 'true');
            if (parentGroup) parentGroup.classList.add('has-open-select');
            const selBtn = menu.querySelector ? menu.querySelector('.itl-cs-option.is-selected') : null;
            if (selBtn && typeof selBtn.scrollIntoView === 'function') {
              selBtn.scrollIntoView({ block: 'nearest' });
            }
          } else {
            wrap.classList.remove('open', 'open-up');
            if (typeof trigger.setAttribute === 'function') trigger.setAttribute('aria-expanded', 'false');
            if (parentGroup) parentGroup.classList.remove('has-open-select');
          }
        });

        select.addEventListener('change', () => sync(false));
        select.addEventListener('focus', () => {
          if (typeof trigger.focus === 'function') trigger.focus();
        });
        if (select.id) {
          const labels = labelMap.get(select.id);
          if (labels) {
            labels.forEach((lbl) => {
              lbl.addEventListener('click', (e) => {
                if (e && typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof trigger.focus === 'function') trigger.focus();
              });
            });
          }
        }

        wrap.appendChild(trigger);
        wrap.appendChild(menu);
        select.parentElement.appendChild(wrap);
        controllers.push({ wrap, trigger, sync });
        sync();
      });

      if (!globalListenersBound && typeof document.addEventListener === 'function') {
        globalListenersBound = true;
        document.addEventListener('click', () => closeAll(null));
        document.addEventListener('keydown', (e) => {
          if (e && e.key === 'Escape' && controllers.some((c) => c.wrap && c.wrap.classList && c.wrap.classList.contains('open'))) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            closeAll(null);
          }
        });
      }
    }

    return { init, refreshAll };
  }

  function copyTextToClipboard(text) {
    const str = String(text == null ? '' : text);
    const fallback = () => new Promise((resolve) => {
      let ok = false;
      try {
        const ta = document.createElement('textarea');
        ta.value = str;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { ok = Boolean(document.execCommand('copy')); } catch (e) { ok = false; }
        ta.remove();
      } catch (e) {
        ok = false;
      }
      resolve(ok);
    });
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(str).then(() => true).catch(fallback);
    }
    return fallback();
  }

  root.ImmerseTL_Popup.core = {
    applyCachedUiAccent,
    normalizeUiAccent,
    updateRangeFill,
    createCustomSelectManager,
    copyTextToClipboard
  };
})();
