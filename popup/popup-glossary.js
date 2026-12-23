// popup/popup-glossary.js - Custom Glossary Drawer & Built-in Game Pack Accordion

(function () {
  const root = (typeof window !== 'undefined') ? window : globalThis;
  root.ImmerseTL_Popup = root.ImmerseTL_Popup || {};

  function initGlossary(deps) {
    const {
      commonApi,
      tr,
      showToast,
      notifyActiveTab,
      elements = {}
    } = deps || {};

    const {
      glossaryEnabledCheckbox,
      openGlossaryBtn,
      glossaryCountBadge,
      glossaryDrawer,
      glossaryBackBtn,
      glossarySourceInput,
      glossaryTargetInput,
      glossaryAddBtn,
      glossarySearchInput,
      glossaryListEl,
      glossaryShareBtn,
      glossaryExportBtn,
      glossaryImportBtn,
      glossaryImportFile
    } = elements;

    let customGlossaryList = [];
    let pendingPass = 'auto';
    let isBuiltinGlossaryOpen = false;
    const openGlossaryPacks = {};
    let autoDetectGlossaryPack = true;
    let autoDetectedPackIds = [];
    let wuwaGlossaryEnabled = false;
    let genshinGlossaryEnabled = false;
    let hsrGlossaryEnabled = false;
    let zzzGlossaryEnabled = false;
    let arknightsGlossaryEnabled = false;

    function syncGlossaryPackVars(src) {
      if (!src || typeof src !== 'object') return;
      if (src.autoDetectGlossaryPack !== undefined) autoDetectGlossaryPack = src.autoDetectGlossaryPack !== false;
      if (src.wuwaGlossaryEnabled !== undefined) wuwaGlossaryEnabled = src.wuwaGlossaryEnabled === true;
      if (src.genshinGlossaryEnabled !== undefined) genshinGlossaryEnabled = src.genshinGlossaryEnabled === true;
      if (src.hsrGlossaryEnabled !== undefined) hsrGlossaryEnabled = src.hsrGlossaryEnabled === true;
      if (src.zzzGlossaryEnabled !== undefined) zzzGlossaryEnabled = src.zzzGlossaryEnabled === true;
      if (src.arknightsGlossaryEnabled !== undefined) arknightsGlossaryEnabled = src.arknightsGlossaryEnabled === true;
    }

    function saveGlossaryList() {
      if (commonApi && typeof commonApi.validateGlossaryEntries === 'function') {
        customGlossaryList = commonApi.validateGlossaryEntries(customGlossaryList);
      }
      renderGlossaryDrawer();
      chrome.storage.local.set({ customGlossary: customGlossaryList });
      notifyActiveTab({ customGlossary: customGlossaryList });
    }

    function renderGlossaryDrawer() {
      if (glossaryCountBadge) glossaryCountBadge.textContent = String(customGlossaryList.length);
      if (!glossaryListEl) return;
      glossaryListEl.textContent = '';

      const q = glossarySearchInput ? (glossarySearchInput.value || '').trim().toLowerCase() : '';
      const filtered = q
        ? customGlossaryList.filter((it) => it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q))
        : customGlossaryList;

      const customSet = new Set(customGlossaryList.map((it) => it.source.toLowerCase()));
      const autoSet = new Set(autoDetectGlossaryPack ? autoDetectedPackIds : []);
      const builtinList = (commonApi && typeof commonApi.getMergedGlossaryEntries === 'function')
        ? commonApi.getMergedGlossaryEntries([], {
            includeWuwa: wuwaGlossaryEnabled || autoSet.has('wuwa'),
            includeGenshin: genshinGlossaryEnabled || autoSet.has('genshin'),
            includeHsr: hsrGlossaryEnabled || autoSet.has('hsr'),
            includeZzz: zzzGlossaryEnabled || autoSet.has('zzz'),
            includeArknights: arknightsGlossaryEnabled || autoSet.has('arknights')
          })
        : ((commonApi && Array.isArray(commonApi.BUILTIN_GLOSSARY_ENTRIES)) ? commonApi.BUILTIN_GLOSSARY_ENTRIES : []);
      const filteredBuiltin = builtinList.filter((it) => {
        if (customSet.has(it.source.toLowerCase())) return false;
        if (!q) return true;
        return it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q);
      });

      const registry = (commonApi && Array.isArray(commonApi.GLOSSARY_PACK_REGISTRY)) ? commonApi.GLOSSARY_PACK_REGISTRY : [];
      let totalRegistryMatches = 0;
      if (q) {
        for (let r = 0; r < registry.length; r++) {
          const regEntries = registry[r] && registry[r].entries;
          if (!Array.isArray(regEntries)) continue;
          for (let j = 0; j < regEntries.length; j++) {
            const it = regEntries[j];
            if (!customSet.has(it.source.toLowerCase()) && (it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q))) {
              totalRegistryMatches++;
            }
          }
        }
      }
      const anyRegistryMatch = totalRegistryMatches > 0;

      if (filtered.length === 0 && filteredBuiltin.length === 0 && !anyRegistryMatch) {
        const empty = document.createElement('div');
        empty.className = 'gd-empty';
        empty.textContent = tr('glossaryEmpty') || 'No glossary entries yet.';
        glossaryListEl.appendChild(empty);
        return;
      }

      if (filtered.length === 0 && !q) {
        const empty = document.createElement('div');
        empty.className = 'gd-empty';
        empty.style.padding = '8px 4px';
        empty.textContent = tr('glossaryEmpty') || 'No glossary entries yet.';
        glossaryListEl.appendChild(empty);
      }

      filtered.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'gd-item';

        const textWrap = document.createElement('div');
        textWrap.className = 'gd-item-text';
        textWrap.title = `${entry.source} → ${entry.target}`;
        const srcSpan = document.createElement('span');
        srcSpan.className = 'gd-src';
        srcSpan.textContent = entry.source;
        const arrSpan = document.createElement('span');
        arrSpan.className = 'gd-arrow';
        arrSpan.textContent = '→';
        const tgtSpan = document.createElement('span');
        tgtSpan.className = 'gd-tgt';
        tgtSpan.textContent = entry.target;

        textWrap.appendChild(srcSpan);
        textWrap.appendChild(arrSpan);
        textWrap.appendChild(tgtSpan);
        textWrap.addEventListener('click', () => {
          if (glossarySourceInput) glossarySourceInput.value = entry.source;
          if (glossaryTargetInput) {
            glossaryTargetInput.value = entry.target;
            if (typeof glossaryTargetInput.focus === 'function') glossaryTargetInput.focus();
          }
          updatePendingPassUI();
        });

        const passPill = document.createElement('button');
        passPill.type = 'button';
        const effectivePass = (commonApi && typeof commonApi.inferGlossaryPass === 'function')
          ? commonApi.inferGlossaryPass(entry.source, entry.pass)
          : (entry.pass === 'pre' ? 'pre' : 'post');
        passPill.className = 'gd-pass-pill';
        passPill.textContent = effectivePass === 'pre'
          ? (tr('lblPassBeforeTl') || 'Before TL')
          : (tr('lblPassAfterTl') || 'After TL');
        passPill.title = tr('tipGlossaryStagePill') || 'Click to toggle Before TL / After TL';
        passPill.addEventListener('click', (e) => {
          e.stopPropagation();
          const nextPass = effectivePass === 'pre' ? 'post' : 'pre';
          customGlossaryList = customGlossaryList.map((it) =>
            it.source.toLowerCase() === entry.source.toLowerCase()
              ? Object.assign({}, it, { pass: nextPass })
              : it
          );
          saveGlossaryList();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'gd-del';
        delBtn.textContent = '×';
        delBtn.title = 'Remove';
        delBtn.addEventListener('click', () => {
          customGlossaryList = customGlossaryList.filter((it) => it.source.toLowerCase() !== entry.source.toLowerCase());
          saveGlossaryList();
        });

        row.appendChild(textWrap);
        row.appendChild(passPill);
        row.appendChild(delBtn);
        glossaryListEl.appendChild(row);
      });

      if (filteredBuiltin.length > 0 || anyRegistryMatch) {
        const box = document.createElement('div');
        box.className = 'gd-builtin-box';

        const stripLeadingEmoji = (str) => String(str || '').replace(/^[^\p{L}\p{N}]+/u, '').trim() || String(str || '');
        const SVG_LAYERS = '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>';
        const SVG_TARGET = '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>';
        const SVG_CHEV_DOWN = '<svg class="ui-ico gd-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
        const SVG_CHEV_RIGHT = '<svg class="ui-ico gd-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

        const isExpanded = isBuiltinGlossaryOpen || Boolean(q);
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'gd-builtin-toggle';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'gd-pack-title-wrap';
        if (typeof document.createElementNS === 'function') {
          const ns = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(ns, 'svg');
          svg.setAttribute('class', 'ui-ico');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('fill', 'none');
          svg.setAttribute('stroke', 'currentColor');
          svg.setAttribute('stroke-width', '1.8');
          svg.setAttribute('stroke-linecap', 'round');
          svg.setAttribute('stroke-linejoin', 'round');
          const pg = document.createElementNS(ns, 'polygon');
          pg.setAttribute('points', '12 2 2 7 12 12 22 7 12 2');
          svg.appendChild(pg);
          ['2 17 12 22 22 17', '2 12 12 17 22 12'].forEach((pts) => {
            const pl = document.createElementNS(ns, 'polyline');
            pl.setAttribute('points', pts);
            svg.appendChild(pl);
          });
          titleSpan.appendChild(svg);
        }
        const builtInText = document.createElement('span');
        builtInText.textContent = 'Built-in';
        const builtInCount = document.createElement('span');
        builtInCount.className = 'gd-pack-count';
        builtInCount.textContent = String(q ? totalRegistryMatches : filteredBuiltin.length);
        titleSpan.appendChild(builtInText);
        titleSpan.appendChild(builtInCount);
        const chevSpan = document.createElement('span');
        chevSpan.className = 'gd-chev-wrap';
        if (commonApi && typeof commonApi.renderSafeNodes === 'function') {
          commonApi.renderSafeNodes(chevSpan, isExpanded ? SVG_CHEV_DOWN : SVG_CHEV_RIGHT);
        }
        toggleBtn.appendChild(titleSpan);
        toggleBtn.appendChild(chevSpan);
        toggleBtn.addEventListener('click', () => {
          isBuiltinGlossaryOpen = !isBuiltinGlossaryOpen;
          renderGlossaryDrawer();
        });
        box.appendChild(toggleBtn);

        if (isExpanded) {
          const body = document.createElement('div');
          body.className = 'gd-builtin-body';

          const autoBar = document.createElement('div');
          autoBar.className = 'gd-pack-bar gd-auto-detect-bar' + (autoDetectGlossaryPack ? '' : ' is-off');
          const autoLabel = document.createElement('span');
          autoLabel.className = 'gd-pack-title-wrap';
          const autoIcoWrap = document.createElement('span');
          if (commonApi && typeof commonApi.renderSafeNodes === 'function') {
            commonApi.renderSafeNodes(autoIcoWrap, SVG_TARGET);
          }
          const autoTextSpan = document.createElement('span');
          autoTextSpan.textContent = tr('lblAutoDetectPack') || 'Auto-Detect Game Pack';
          autoLabel.appendChild(autoIcoWrap.firstChild);
          autoLabel.appendChild(autoTextSpan);
          const autoPill = document.createElement('button');
          autoPill.type = 'button';
          autoPill.className = 'gd-pack-pill' + (autoDetectGlossaryPack ? ' is-on' : '');
          autoPill.textContent = autoDetectGlossaryPack ? 'ON' : 'OFF';
          autoPill.addEventListener('click', (e) => {
            e.stopPropagation();
            autoDetectGlossaryPack = !autoDetectGlossaryPack;
            const patch = { autoDetectGlossaryPack };
            chrome.storage.local.set(patch);
            notifyActiveTab(patch);
            renderGlossaryDrawer();
          });
          autoBar.appendChild(autoLabel);
          autoBar.appendChild(autoPill);
          body.appendChild(autoBar);

          const packStateMap = {
            wuwaGlossaryEnabled: { get: () => wuwaGlossaryEnabled, set: (v) => { wuwaGlossaryEnabled = v; } },
            genshinGlossaryEnabled: { get: () => genshinGlossaryEnabled, set: (v) => { genshinGlossaryEnabled = v; } },
            hsrGlossaryEnabled: { get: () => hsrGlossaryEnabled, set: (v) => { hsrGlossaryEnabled = v; } },
            zzzGlossaryEnabled: { get: () => zzzGlossaryEnabled, set: (v) => { zzzGlossaryEnabled = v; } },
            arknightsGlossaryEnabled: { get: () => arknightsGlossaryEnabled, set: (v) => { arknightsGlossaryEnabled = v; } }
          };
          const packGroups = registry.map((reg) => ({
            id: reg.id,
            label: stripLeadingEmoji(reg.label),
            entries: reg.entries || [],
            key: reg.key || null,
            get: reg.key && packStateMap[reg.key] ? packStateMap[reg.key].get : null,
            set: reg.key && packStateMap[reg.key] ? packStateMap[reg.key].set : null
          }));

          packGroups.forEach((p) => {
            const groupEntries = p.entries.filter((it) => {
              if (customSet.has(it.source.toLowerCase())) return false;
              if (!q) return true;
              return it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q);
            });
            if (q && groupEntries.length === 0) return;

            const isPackOpen = Boolean(openGlossaryPacks[p.id]) || Boolean(q);
            const packBar = document.createElement('div');
            const isAutoHit = autoSet.has(p.id);
            const isPackOn = !p.key || p.get() || isAutoHit;
            packBar.className = 'gd-pack-bar' + (isPackOn ? '' : ' is-off');
            packBar.addEventListener('click', () => {
              openGlossaryPacks[p.id] = !openGlossaryPacks[p.id];
              renderGlossaryDrawer();
            });

            const packLabel = document.createElement('span');
            packLabel.className = 'gd-pack-title-wrap';
            const chevWrap = document.createElement('span');
            if (commonApi && typeof commonApi.renderSafeNodes === 'function') {
              commonApi.renderSafeNodes(chevWrap, isPackOpen ? SVG_CHEV_DOWN : SVG_CHEV_RIGHT);
            }
            const nameSpan = document.createElement('span');
            nameSpan.textContent = p.label;
            const cntSpan = document.createElement('span');
            cntSpan.className = 'gd-pack-count';
            cntSpan.textContent = String(groupEntries.length);
            packLabel.appendChild(chevWrap.firstChild);
            packLabel.appendChild(nameSpan);
            packLabel.appendChild(cntSpan);
            packBar.appendChild(packLabel);

            if (p.key) {
              const rightGroup = document.createElement('span');
              rightGroup.style.display = 'inline-flex';
              rightGroup.style.alignItems = 'center';
              rightGroup.style.gap = '4px';
              if (isAutoHit) {
                const autoBadge = document.createElement('span');
                autoBadge.className = 'gd-auto-badge';
                autoBadge.textContent = tr('lblAutoPackTag') || 'AUTO';
                rightGroup.appendChild(autoBadge);
                if (!p.get()) {
                  const dismissBtn = document.createElement('button');
                  dismissBtn.type = 'button';
                  dismissBtn.className = 'gd-pack-pill';
                  dismissBtn.title = tr('btnDismissAutoPack') || 'Off';
                  dismissBtn.textContent = '✕';
                  dismissBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    autoDetectedPackIds = autoDetectedPackIds.filter((id) => id !== p.id);
                    if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.query === 'function') {
                      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                        if (tabs && tabs[0] && tabs[0].id !== undefined) {
                          chrome.tabs.sendMessage(tabs[0].id, { action: 'dismissAutoPack', packId: p.id });
                        }
                      });
                    }
                    renderGlossaryDrawer();
                  });
                  rightGroup.appendChild(dismissBtn);
                }
              }
              const packPill = document.createElement('button');
              packPill.type = 'button';
              const isOn = p.get();
              packPill.className = 'gd-pack-pill' + (isOn ? ' is-on' : '');
              packPill.textContent = isOn ? 'ON' : 'OFF';
              packPill.addEventListener('click', (e) => {
                e.stopPropagation();
                const nextVal = !p.get();
                p.set(nextVal);
                const patch = { [p.key]: nextVal };
                chrome.storage.local.set(patch);
                notifyActiveTab(patch);
                renderGlossaryDrawer();
              });
              rightGroup.appendChild(packPill);
              packBar.appendChild(rightGroup);
            }

            body.appendChild(packBar);

            if (isPackOpen && groupEntries.length > 0) {
              const itemsWrap = document.createElement('div');
              itemsWrap.className = 'gd-pack-items';
              const maxVisible = (openGlossaryPacks[p.id] === 'all') ? groupEntries.length : 120;
              const visibleEntries = groupEntries.slice(0, maxVisible);
              const frag = document.createDocumentFragment();
              visibleEntries.forEach((entry) => {
                const row = document.createElement('div');
                row.className = 'gd-item';

                const textWrap = document.createElement('div');
                textWrap.className = 'gd-item-text';
                textWrap.title = `${entry.source} → ${entry.target}`;
                const srcSpan = document.createElement('span');
                srcSpan.className = 'gd-src';
                srcSpan.textContent = entry.source;
                const arrSpan = document.createElement('span');
                arrSpan.className = 'gd-arrow';
                arrSpan.textContent = '→';
                const tgtSpan = document.createElement('span');
                tgtSpan.className = 'gd-tgt';
                tgtSpan.textContent = entry.target;

                textWrap.appendChild(srcSpan);
                textWrap.appendChild(arrSpan);
                textWrap.appendChild(tgtSpan);
                textWrap.addEventListener('click', () => {
                  if (glossarySourceInput) glossarySourceInput.value = entry.source;
                  if (glossaryTargetInput) {
                    glossaryTargetInput.value = entry.target;
                    if (typeof glossaryTargetInput.focus === 'function') glossaryTargetInput.focus();
                  }
                });

                const badge = document.createElement('span');
                badge.className = 'gd-builtin-badge';
                badge.textContent = 'Built-in';

                row.appendChild(textWrap);
                row.appendChild(badge);
                frag.appendChild(row);
              });
              itemsWrap.appendChild(frag);
              if (groupEntries.length > visibleEntries.length) {
                const moreBtn = document.createElement('button');
                moreBtn.type = 'button';
                moreBtn.className = 'gd-pack-bar';
                moreBtn.style.justifyContent = 'center';
                moreBtn.textContent = `+ Show all ${groupEntries.length} items (or use search)`;
                moreBtn.addEventListener('click', () => {
                  openGlossaryPacks[p.id] = 'all';
                  renderGlossaryDrawer();
                });
                itemsWrap.appendChild(moreBtn);
              }
              body.appendChild(itemsWrap);
            }
          });

          box.appendChild(body);
        }

        glossaryListEl.appendChild(box);
      }
    }

    if (glossaryEnabledCheckbox) {
      glossaryEnabledCheckbox.addEventListener('change', (e) => {
        const checked = e.target.checked;
        chrome.storage.local.set({ glossaryEnabled: checked });
        notifyActiveTab({ glossaryEnabled: checked });
      });
    }

    let glossaryDataPromise = null;
    function ensureGlossaryDataLoaded() {
      if (typeof window !== 'undefined' && window.ImmerseTL_Glossaries) {
        return Promise.resolve();
      }
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return Promise.resolve();
      }
      if (glossaryDataPromise) return glossaryDataPromise;
      glossaryDataPromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = 'data/glossaries.js';
        script.onload = () => resolve();
        script.onerror = () => { glossaryDataPromise = null; resolve(); };
        (document.head || document.body || document.documentElement).appendChild(script);
      });
      return glossaryDataPromise;
    }

    if (openGlossaryBtn && glossaryDrawer) {
      openGlossaryBtn.addEventListener('click', () => {
        renderGlossaryDrawer();
        glossaryDrawer.classList.add('open');
        if (typeof window === 'undefined' || !window.ImmerseTL_Glossaries) {
          ensureGlossaryDataLoaded().then(() => {
            if (glossaryDrawer.classList.contains('open')) {
              renderGlossaryDrawer();
            }
          });
        }
      });
    }

    if (glossaryBackBtn && glossaryDrawer) {
      glossaryBackBtn.addEventListener('click', () => {
        glossaryDrawer.classList.remove('open');
      });
    }

    const passToggleBtn = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('glossaryPassToggle')
      : null;

    function updatePendingPassUI() {
      if (!passToggleBtn) return;
      const srcVal = glossarySourceInput ? (glossarySourceInput.value || '') : '';
      const eff = (commonApi && typeof commonApi.inferGlossaryPass === 'function')
        ? commonApi.inferGlossaryPass(srcVal, pendingPass)
        : (pendingPass === 'pre' ? 'pre' : 'post');
      const effLabel = eff === 'pre'
        ? (tr('lblPassBeforeTl') || 'Before TL')
        : (tr('lblPassAfterTl') || 'After TL');
      passToggleBtn.textContent = pendingPass === 'auto'
        ? `${tr('lblPassAuto') || 'Auto'} · ${effLabel}`
        : effLabel;
      if (passToggleBtn.classList) {
        passToggleBtn.classList.toggle('is-override', pendingPass !== 'auto');
      }
    }

    if (passToggleBtn) {
      passToggleBtn.addEventListener('click', () => {
        pendingPass = pendingPass === 'auto' ? 'post' : (pendingPass === 'post' ? 'pre' : 'auto');
        updatePendingPassUI();
      });
    }
    if (glossarySourceInput) {
      glossarySourceInput.addEventListener('input', updatePendingPassUI);
    }
    updatePendingPassUI();

    if (glossaryAddBtn) {
      const handleAddGlossary = () => {
        const source = glossarySourceInput ? (glossarySourceInput.value || '').trim() : '';
        const target = glossaryTargetInput ? (glossaryTargetInput.value || '').trim() : '';
        if (!source || !target) return;
        const maxEntries = (commonApi && commonApi.GLOSSARY_MAX_ENTRIES) || 500;
        const exists = customGlossaryList.some((it) => it.source.toLowerCase() === source.toLowerCase());
        if (!exists && customGlossaryList.length >= maxEntries) {
          showToast('⚠️ ' + (tr('msgGlossaryLimitReached') || `Max ${maxEntries} custom glossary entries reached`));
          return;
        }
        const newEntry = { source, target, pass: pendingPass };
        if (commonApi && typeof commonApi.mergeGlossaryEntries === 'function') {
          customGlossaryList = commonApi.mergeGlossaryEntries(customGlossaryList, [newEntry]);
        } else {
          customGlossaryList.push(newEntry);
        }
        if (glossarySourceInput) glossarySourceInput.value = '';
        if (glossaryTargetInput) glossaryTargetInput.value = '';
        pendingPass = 'auto';
        updatePendingPassUI();
        saveGlossaryList();
        showToast(`✓ ${source} → ${target}`);
      };
      glossaryAddBtn.addEventListener('click', handleAddGlossary);
      if (glossaryTargetInput) {
        glossaryTargetInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleAddGlossary();
          }
        });
      }
    }

    let glossarySearchTimer = null;
    if (glossarySearchInput) {
      glossarySearchInput.addEventListener('input', () => {
        if (glossarySearchTimer) clearTimeout(glossarySearchTimer);
        glossarySearchTimer = setTimeout(() => {
          glossarySearchTimer = null;
          renderGlossaryDrawer();
        }, 120);
      });
    }

    if (glossaryShareBtn) {
      glossaryShareBtn.addEventListener('click', () => {
        if (!commonApi || typeof commonApi.encodeShareCode !== 'function') return;
        if (!Array.isArray(customGlossaryList) || customGlossaryList.length === 0) {
          showToast('⚠️ ' + (tr('msgGlossaryEmpty') || 'No custom glossary entries to share'));
          return;
        }
        const code = commonApi.encodeShareCode('glossary', customGlossaryList);
        const coreApi = window.ImmerseTL_Popup && window.ImmerseTL_Popup.core;
        if (coreApi && typeof coreApi.copyTextToClipboard === 'function') {
          coreApi.copyTextToClipboard(code)
            .then((ok) => { if (ok) showToast('✓ ' + (tr('msgCodeCopied') || 'Share code copied!')); });
        }
      });
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && glossaryDrawer && glossaryDrawer.classList && glossaryDrawer.classList.contains('open')) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          glossaryDrawer.classList.remove('open');
        }
      });
    }

    if (glossaryExportBtn) {
      glossaryExportBtn.addEventListener('click', () => {
        if (!Array.isArray(customGlossaryList) || customGlossaryList.length === 0) {
          showToast('⚠️ ' + (tr('msgGlossaryEmptyExport') || 'No custom glossary entries to export'));
          return;
        }
        const blob = new Blob([JSON.stringify(customGlossaryList, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `immersetl-glossary-${new Date().toISOString().slice(0, 10)}.json`;
        if (document.body && typeof document.body.appendChild === 'function') {
          document.body.appendChild(a);
        }
        a.click();
        if (a.parentNode && typeof a.parentNode.removeChild === 'function') {
          a.parentNode.removeChild(a);
        }
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    }

    if (glossaryImportBtn && glossaryImportFile) {
      glossaryImportBtn.addEventListener('click', () => glossaryImportFile.click());
      glossaryImportFile.addEventListener('change', (e) => {
        const file = e.target && e.target.files ? e.target.files[0] : null;
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '[]'));
            const validEntries = (Array.isArray(parsed) && commonApi && typeof commonApi.validateGlossaryEntries === 'function')
              ? commonApi.validateGlossaryEntries(parsed)
              : (Array.isArray(parsed) ? parsed.filter(it => it && it.source && it.target) : []);
            if (Array.isArray(parsed) && validEntries.length > 0) {
              const prevSources = new Set(customGlossaryList.map(e => String(e.source || '').trim().toLowerCase()));
              const newUniqueSources = new Set(prevSources);
              for (const entry of validEntries) {
                const key = String(entry.source || '').trim().toLowerCase();
                if (key) newUniqueSources.add(key);
              }
              customGlossaryList = (commonApi && typeof commonApi.mergeGlossaryEntries === 'function')
                ? commonApi.mergeGlossaryEntries(customGlossaryList, validEntries)
                : customGlossaryList.concat(validEntries);
              saveGlossaryList();
              const maxEntries = (commonApi && commonApi.GLOSSARY_MAX_ENTRIES) || 500;
              if (newUniqueSources.size > maxEntries || (customGlossaryList.length >= maxEntries && customGlossaryList.length < newUniqueSources.size)) {
                showToast(`⚠️ Glossary limit (${maxEntries}) reached — some entries were truncated`);
              } else {
                showToast(`✓ Imported ${validEntries.length}`);
              }
            } else {
              showToast('⚠️ ' + (tr('msgGlossaryInvalid') || 'Invalid glossary JSON file'));
            }
          } catch (err) {
            showToast('⚠️ ' + (tr('msgGlossaryInvalid') || 'Invalid glossary JSON file'));
          }
          glossaryImportFile.value = '';
        };
        reader.readAsText(file);
      });
    }

    function syncFromStorage(items) {
      if (!items || typeof items !== 'object') return;
      customGlossaryList = Array.isArray(items.customGlossary) ? items.customGlossary.slice() : [];
      syncGlossaryPackVars(items);
      if (glossaryDrawer && glossaryDrawer.classList && glossaryDrawer.classList.contains('open')) {
        renderGlossaryDrawer();
      } else if (glossaryCountBadge) {
        glossaryCountBadge.textContent = String(customGlossaryList.length);
      }
    }

    function mergeImportedEntries(entries) {
      if (!Array.isArray(entries)) return;
      const newUniqueSources = new Set(customGlossaryList.map(e => String(e.source || '').trim().toLowerCase()));
      for (const entry of entries) {
        const key = String(entry && entry.source || '').trim().toLowerCase();
        if (key) newUniqueSources.add(key);
      }
      customGlossaryList = (commonApi && typeof commonApi.mergeGlossaryEntries === 'function')
        ? commonApi.mergeGlossaryEntries(customGlossaryList, entries)
        : customGlossaryList.concat(entries);
      saveGlossaryList();
      const maxEntries = (commonApi && commonApi.GLOSSARY_MAX_ENTRIES) || 500;
      if (newUniqueSources.size > maxEntries || (customGlossaryList.length >= maxEntries && customGlossaryList.length < newUniqueSources.size)) {
        showToast(`⚠️ Glossary limit (${maxEntries}) reached — some entries were truncated`);
      }
    }

    function setAutoDetectedPacks(ids) {
      autoDetectedPackIds = Array.isArray(ids) ? ids.slice() : [];
      if (glossaryDrawer && glossaryDrawer.classList && glossaryDrawer.classList.contains('open')) {
        renderGlossaryDrawer();
      }
    }

    return {
      syncFromStorage,
      renderGlossaryDrawer,
      saveGlossaryList,
      mergeImportedEntries,
      setAutoDetectedPacks,
      getCustomList: () => customGlossaryList.slice(),
      getPackFlags: () => ({
        autoDetectGlossaryPack,
        wuwaGlossaryEnabled,
        genshinGlossaryEnabled,
        hsrGlossaryEnabled,
        zzzGlossaryEnabled,
        arknightsGlossaryEnabled
      })
    };
  }

  root.ImmerseTL_Popup.initGlossary = initGlossary;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initGlossary };
  }
})();
