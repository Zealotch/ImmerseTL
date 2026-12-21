// popup/popup-channels.js - Per-Channel Auto Profile & Full Backup/Restore (.JSON)

(function () {
  const root = (typeof window !== 'undefined') ? window : globalThis;
  root.ImmerseTL_Popup = root.ImmerseTL_Popup || {};

  function initChannelsAndBackup(deps) {
    const {
      commonApi,
      tr,
      showToast,
      showCustomModal,
      notifyActiveTab,
      getChannelSnapshot,
      onAutoDetectedPacks,
      onBackupRestored,
      elements = {}
    } = deps || {};

    const {
      toggleChannelListBtn,
      channelCountBadge,
      activeChannelLabel,
      pinChannelBtn,
      unpinChannelBtn,
      muteChannelBtn,
      channelPinnedList,
      exportBackupBtn,
      importBackupBtn,
      backupImportFile
    } = elements;

    let channelProfilesMap = {};
    let disabledChannelsList = [];
    let activeChannelInfo = null;
    let isPinnedListDirty = true;

    function renderChannelProfileUI() {
      const keys = Object.keys(channelProfilesMap);
      if (channelCountBadge) channelCountBadge.textContent = String(keys.length + disabledChannelsList.length);

      if (activeChannelLabel) {
        if (activeChannelInfo && activeChannelInfo.key) {
          activeChannelLabel.textContent = activeChannelInfo.name || activeChannelInfo.key;
          if (activeChannelLabel.classList) activeChannelLabel.classList.add('is-active');
        } else {
          activeChannelLabel.textContent = tr('channelNoneActive') || 'Open a YouTube video to pin its channel';
          if (activeChannelLabel.classList) activeChannelLabel.classList.remove('is-active');
        }
      }

      const isPinned = Boolean(activeChannelInfo && activeChannelInfo.key && channelProfilesMap[activeChannelInfo.key]);
      if (pinChannelBtn) {
        pinChannelBtn.style.display = (activeChannelInfo && activeChannelInfo.key) ? 'inline-flex' : 'none';
        pinChannelBtn.textContent = isPinned
          ? (tr('btnUpdatePin') || '📌 Update')
          : (tr('btnPinChannel') || '📌 Pin');
      }
      if (unpinChannelBtn) {
        unpinChannelBtn.style.display = isPinned ? 'inline-flex' : 'none';
      }
      if (muteChannelBtn) {
        const hasChannel = Boolean(activeChannelInfo && activeChannelInfo.key);
        const normKey = hasChannel ? String(activeChannelInfo.key).trim().toLowerCase() : '';
        const isMuted = Boolean(normKey && disabledChannelsList.includes(normKey));
        muteChannelBtn.style.display = hasChannel ? 'inline-flex' : 'none';
        muteChannelBtn.textContent = isMuted
          ? (tr('btnUnmuteChannel') || '🔊 Unmute')
          : (tr('btnMuteChannel') || '🚫 Mute');
      }

      if (channelPinnedList) {
        if (channelPinnedList.classList && !channelPinnedList.classList.contains('open')) {
          isPinnedListDirty = true;
          return;
        }
        isPinnedListDirty = false;
        channelPinnedList.innerHTML = '';
        if (keys.length === 0 && disabledChannelsList.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'gd-empty';
          empty.style.padding = '8px 4px';
          empty.textContent = tr('channelSavedListEmpty') || 'No pinned channels yet.';
          channelPinnedList.appendChild(empty);
        } else {
          keys.forEach((k) => {
            const entry = channelProfilesMap[k];
            const row = document.createElement('div');
            row.className = 'gd-item';

            const lbl = document.createElement('div');
            lbl.className = 'gd-item-text';
            const nameSpan = document.createElement('span');
            nameSpan.className = 'gd-src';
            nameSpan.textContent = entry.name || k;
            const metaSpan = document.createElement('span');
            metaSpan.className = 'gd-arrow';
            metaSpan.textContent = `(${(entry.settings && entry.settings.translateMode === 'dual') ? 'Dual' : 'Single'} · ${(entry.settings && entry.settings.subtitleTheme) || 'default'})`;
            lbl.appendChild(nameSpan);
            lbl.appendChild(metaSpan);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'gd-del';
            delBtn.textContent = '✕';
            delBtn.addEventListener('click', () => {
              delete channelProfilesMap[k];
              persistChannelProfiles();
            });

            row.appendChild(lbl);
            row.appendChild(delBtn);
            channelPinnedList.appendChild(row);
          });

          if (disabledChannelsList.length > 0) {
            const hdr = document.createElement('div');
            hdr.className = 'gd-section-header';
            hdr.textContent = `🚫 Muted (${disabledChannelsList.length})`;
            channelPinnedList.appendChild(hdr);

            disabledChannelsList.forEach((mutedKey) => {
              const row = document.createElement('div');
              row.className = 'gd-item';

              const lbl = document.createElement('div');
              lbl.className = 'gd-item-text';
              const nameSpan = document.createElement('span');
              nameSpan.className = 'gd-src';
              nameSpan.textContent = mutedKey;
              lbl.appendChild(nameSpan);

              const unmuteBtn = document.createElement('button');
              unmuteBtn.type = 'button';
              unmuteBtn.className = 'gd-del';
              unmuteBtn.textContent = '✕';
              unmuteBtn.addEventListener('click', () => {
                disabledChannelsList = disabledChannelsList.filter(k => k !== mutedKey);
                chrome.storage.local.set({ disabledChannels: disabledChannelsList });
                notifyActiveTab({ disabledChannels: disabledChannelsList });
                renderChannelProfileUI();
              });

              row.appendChild(lbl);
              row.appendChild(unmuteBtn);
              channelPinnedList.appendChild(row);
            });
          }
        }
      }
    }

    function persistChannelProfiles() {
      renderChannelProfileUI();
      chrome.storage.local.set({ channelProfiles: channelProfilesMap });
      notifyActiveTab({ channelProfiles: channelProfilesMap });
    }

    function queryActiveYouTubeChannel() {
      try {
        if (!chrome || !chrome.tabs || typeof chrome.tabs.query !== 'function') return;
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const tab = tabs && tabs[0];
          if (!tab || !tab.id) return;
          chrome.tabs.sendMessage(tab.id, { action: 'getActiveChannelInfo' }, (resp) => {
            if (chrome.runtime && chrome.runtime.lastError) return;
            if (resp && Array.isArray(resp.autoDetectedPacks) && typeof onAutoDetectedPacks === 'function') {
              onAutoDetectedPacks(resp.autoDetectedPacks);
            }
            if (resp && resp.channel && resp.channel.key) {
              activeChannelInfo = resp.channel;
              renderChannelProfileUI();
            }
          });
        });
      } catch (e) {}
    }

    if (toggleChannelListBtn && channelPinnedList) {
      toggleChannelListBtn.addEventListener('click', () => {
        if (channelPinnedList.classList) {
          if (channelPinnedList.classList.contains('open')) {
            channelPinnedList.classList.remove('open');
          } else {
            channelPinnedList.classList.add('open');
            if (isPinnedListDirty) renderChannelProfileUI();
          }
        }
      });
    }

    if (pinChannelBtn) {
      pinChannelBtn.addEventListener('click', () => {
        if (!activeChannelInfo || !activeChannelInfo.key) return;
        if (!Object.prototype.hasOwnProperty.call(channelProfilesMap, activeChannelInfo.key) && Object.keys(channelProfilesMap).length >= 200) {
          showToast('⚠️ Maximum 200 channel profiles reached');
          return;
        }
        const snapshot = typeof getChannelSnapshot === 'function' ? getChannelSnapshot() : {};
        channelProfilesMap[activeChannelInfo.key] = {
          key: activeChannelInfo.key,
          name: activeChannelInfo.name || activeChannelInfo.key,
          settings: snapshot,
          updatedAt: Date.now()
        };
        persistChannelProfiles();
        showToast(`✓ ${activeChannelInfo.name || activeChannelInfo.key}`);
      });
    }

    if (unpinChannelBtn) {
      unpinChannelBtn.addEventListener('click', () => {
        if (!activeChannelInfo || !activeChannelInfo.key) return;
        delete channelProfilesMap[activeChannelInfo.key];
        persistChannelProfiles();
        showToast('✓ Unpinned');
      });
    }

    if (muteChannelBtn) {
      muteChannelBtn.addEventListener('click', () => {
        if (!activeChannelInfo || !activeChannelInfo.key) return;
        const normKey = String(activeChannelInfo.key).trim().toLowerCase();
        const idx = disabledChannelsList.indexOf(normKey);
        if (idx >= 0) {
          disabledChannelsList.splice(idx, 1);
          showToast('🔊 Channel Unmuted');
        } else {
          if (disabledChannelsList.length >= 200) {
            showToast('⚠️ Maximum 200 muted channels reached');
            return;
          }
          disabledChannelsList.push(normKey);
          showToast('🚫 Channel Muted');
        }
        chrome.storage.local.set({ disabledChannels: disabledChannelsList });
        notifyActiveTab({ disabledChannels: disabledChannelsList });
        renderChannelProfileUI();
      });
    }

    if (exportBackupBtn) {
      exportBackupBtn.addEventListener('click', () => {
        const defaults = commonApi ? commonApi.DEFAULT_SETTINGS : {};
        chrome.storage.local.get(defaults, (items) => {
          const payload = (commonApi && typeof commonApi.buildBackupPayload === 'function')
            ? commonApi.buildBackupPayload(items)
            : { app: 'ImmerseTL', version: 1, exportedAt: new Date().toISOString(), data: items };
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `immersetl-backup-${new Date().toISOString().slice(0, 10)}.json`;
          if (document.body && typeof document.body.appendChild === 'function') {
            document.body.appendChild(a);
          }
          a.click();
          if (a.parentNode && typeof a.parentNode.removeChild === 'function') {
            a.parentNode.removeChild(a);
          }
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast('✓ Backup exported');
        });
      });
    }

    if (importBackupBtn && backupImportFile) {
      importBackupBtn.addEventListener('click', () => backupImportFile.click());
      backupImportFile.addEventListener('change', (e) => {
        const file = e.target && e.target.files ? e.target.files[0] : null;
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const parsed = (commonApi && typeof commonApi.parseBackupPayload === 'function')
            ? commonApi.parseBackupPayload(String(reader.result || ''))
            : { ok: false };
          backupImportFile.value = '';
          if (!parsed.ok) {
            showCustomModal({
              type: 'alert',
              message: tr('msgBackupInvalid') || 'Invalid ImmerseTL backup file.'
            }, () => {});
            return;
          }
          showCustomModal({
            type: 'confirm',
            message: tr('confirmImportBackup') || 'Restore settings, presets, glossary, and channel profiles from this backup file?'
          }, (confirmed) => {
            if (!confirmed) return;
            const restored = parsed.data;
            channelProfilesMap = restored.channelProfiles || {};
            disabledChannelsList = Array.isArray(restored.disabledChannels) ? restored.disabledChannels.slice() : [];
            if (typeof onBackupRestored === 'function') {
              onBackupRestored(restored);
            }
          });
        };
        reader.readAsText(file);
      });
    }

    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => queryActiveYouTubeChannel(), { timeout: 250 });
    } else if (typeof setTimeout === 'function') {
      setTimeout(() => queryActiveYouTubeChannel(), 80);
    } else {
      queryActiveYouTubeChannel();
    }

    function syncFromStorage(items) {
      if (!items || typeof items !== 'object') return;
      channelProfilesMap = (items.channelProfiles && typeof items.channelProfiles === 'object')
        ? Object.assign({}, items.channelProfiles)
        : {};
      disabledChannelsList = Array.isArray(items.disabledChannels) ? items.disabledChannels.slice() : [];
      renderChannelProfileUI();
    }

    return {
      syncFromStorage,
      renderChannelProfileUI,
      queryActiveYouTubeChannel,
      getChannelProfiles: () => Object.assign({}, channelProfilesMap),
      getDisabledChannels: () => disabledChannelsList.slice()
    };
  }

  root.ImmerseTL_Popup.initChannelsAndBackup = initChannelsAndBackup;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initChannelsAndBackup };
  }
})();
