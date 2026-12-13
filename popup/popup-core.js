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

    function refreshAll() {
      controllers.forEach((ctrl) => ctrl.sync());
    }

    function init() {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      const selects = document.querySelectorAll('.select-wrapper > select');
      if (!selects || selects.length === 0) return;

      const closeAll = (exceptWrap = null) => {
        controllers.forEach((ctrl) => {
          if (ctrl.wrap !== exceptWrap) {
            ctrl.wrap.classList.remove('open', 'open-up');
            const grp = ctrl.wrap.closest ? ctrl.wrap.closest('.setting-group') : null;
            if (grp) grp.classList.remove('has-open-select');
          }
        });
      };

      selects.forEach((select) => {
        if (!select || select._itlEnhanced || !select.parentElement) return;
        select._itlEnhanced = true;
        select.classList.add('itl-native-select-hidden');

        const wrap = document.createElement('div');
        wrap.className = 'itl-cs-wrap';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'itl-cs-trigger';

        const labelSpan = document.createElement('span');
        labelSpan.className = 'itl-cs-label';
        trigger.appendChild(labelSpan);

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
          sync();
          const selBtn = menu.querySelector ? menu.querySelector('.itl-cs-option.is-selected') : null;
          if (selBtn && typeof selBtn.scrollIntoView === 'function') {
            selBtn.scrollIntoView({ block: 'nearest' });
          }
        };

        const sync = () => {
          menu.innerHTML = '';
          const selectedOpt = select.options && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
          labelSpan.textContent = selectedOpt ? selectedOpt.textContent : '';

          const appendOptionBtn = (opt) => {
            if (opt.hidden) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'itl-cs-option' + (opt.value === select.value ? ' is-selected' : '');
            btn.textContent = opt.textContent;
            btn.disabled = Boolean(opt.disabled);
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (select.value !== opt.value) {
                select.value = opt.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
              }
              wrap.classList.remove('open', 'open-up');
              const pg = wrap.closest ? wrap.closest('.setting-group') : null;
              if (pg) pg.classList.remove('has-open-select');
              sync();
            });
            menu.appendChild(btn);
          };

          const allOpts = getEnabledOptions();
          const isLong = allOpts.length > 7;
          if (isLong) {
            const upBtn = document.createElement('button');
            upBtn.type = 'button';
            upBtn.className = 'itl-cs-scroll-step itl-cs-scroll-up';
            upBtn.textContent = '▲';
            upBtn.setAttribute('aria-label', 'Scroll up');
            upBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              menu.scrollTop = Math.max(0, menu.scrollTop - 88);
            });
            menu.appendChild(upBtn);
          }

          Array.from(select.children || []).forEach((node) => {
            if (node.tagName === 'OPTGROUP') {
              const visibleOpts = Array.from(node.children || []).filter((opt) => opt.tagName === 'OPTION' && !opt.hidden);
              if (visibleOpts.length === 0) return;
              const grp = document.createElement('div');
              grp.className = 'itl-cs-group-label';
              grp.textContent = node.label || '';
              menu.appendChild(grp);
              visibleOpts.forEach((opt) => appendOptionBtn(opt));
            } else if (node.tagName === 'OPTION') {
              appendOptionBtn(node);
            }
          });

          if (isLong) {
            const downBtn = document.createElement('button');
            downBtn.type = 'button';
            downBtn.className = 'itl-cs-scroll-step itl-cs-scroll-down';
            downBtn.textContent = '▼';
            downBtn.setAttribute('aria-label', 'Scroll down');
            downBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              menu.scrollTop += 88;
            });
            menu.appendChild(downBtn);
          }
        };

        trigger.addEventListener('keydown', (e) => {
          if (!e) return;
          if (e.key === 'ArrowDown') {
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
            sync();
            const rect = trigger.getBoundingClientRect();
            if (rect && rect.bottom > 360) wrap.classList.add('open-up');
            else wrap.classList.remove('open-up');
            wrap.classList.add('open');
            if (parentGroup) parentGroup.classList.add('has-open-select');
            const selBtn = menu.querySelector ? menu.querySelector('.itl-cs-option.is-selected') : null;
            if (selBtn && typeof selBtn.scrollIntoView === 'function') {
              selBtn.scrollIntoView({ block: 'nearest' });
            }
          } else {
            wrap.classList.remove('open', 'open-up');
            if (parentGroup) parentGroup.classList.remove('has-open-select');
          }
        });

        select.addEventListener('change', sync);

        wrap.appendChild(trigger);
        wrap.appendChild(menu);
        select.parentElement.appendChild(wrap);
        controllers.push({ wrap, sync });
        sync();
      });

      document.addEventListener('click', () => closeAll(null));
      document.addEventListener('keydown', (e) => {
        if (e && e.key === 'Escape') closeAll(null);
      });
    }

    return { init, refreshAll };
  }

  root.ImmerseTL_Popup.core = {
    applyCachedUiAccent,
    normalizeUiAccent,
    updateRangeFill,
    createCustomSelectManager
  };
})();
