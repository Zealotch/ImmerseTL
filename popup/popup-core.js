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
              sync();
            });
            menu.appendChild(btn);
          };

          Array.from(select.children || []).forEach((node) => {
            if (node.tagName === 'OPTGROUP') {
              const grp = document.createElement('div');
              grp.className = 'itl-cs-group-label';
              grp.textContent = node.label || '';
              menu.appendChild(grp);
              Array.from(node.children || []).forEach((opt) => {
                if (opt.tagName === 'OPTION') appendOptionBtn(opt);
              });
            } else if (node.tagName === 'OPTION') {
              appendOptionBtn(node);
            }
          });
        };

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
