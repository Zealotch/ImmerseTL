// popup/popup-preview.js - Live Animation Preview & Interactive Feature Preview Stage

(function () {
  const root = (typeof window !== 'undefined') ? window : globalThis;
  root.ImmerseTL_Popup = root.ImmerseTL_Popup || {};

  function replayAnimationPreview(animationLevelSelect) {
    const animPreviewText = typeof document !== 'undefined' ? document.getElementById('animPreviewText') : null;
    if (!animPreviewText) return;
    const anim = animationLevelSelect ? animationLevelSelect.value : 'full';
    const animClasses = [
      'prev-anim-fade', 'prev-anim-slide-up', 'prev-anim-expand', 'prev-anim-slice',
      'prev-anim-bounce', 'prev-anim-burn', 'prev-anim-ripple', 'prev-anim-flip',
      'prev-anim-blur-focus', 'prev-anim-elastic',
      'prev-anim-drop-in', 'prev-anim-zoom-fade', 'prev-anim-type-snap', 'prev-anim-glow-reveal', 'prev-anim-typewriter'
    ];
    animPreviewText.classList.remove(...animClasses);
    animPreviewText.textContent = 'Sample subtitle animation 字幕';
    void animPreviewText.offsetWidth;
    if (anim === 'off') return;
    if (anim === 'word-pop') {
      const words = animPreviewText.textContent.split(/\s+/);
      animPreviewText.textContent = '';
      words.forEach((w, i) => {
        if (i > 0) animPreviewText.appendChild(document.createTextNode(' '));
        const sp = document.createElement('span');
        sp.className = 'anim-preview-word';
        if (sp.style && typeof sp.style.setProperty === 'function') sp.style.setProperty('--word-idx', String(i));
        sp.textContent = w;
        animPreviewText.appendChild(sp);
      });
      return;
    }
    const classMap = {
      'slide-up': 'prev-anim-slide-up',
      'expand': 'prev-anim-expand',
      'slice': 'prev-anim-slice',
      'bounce': 'prev-anim-bounce',
      'burn': 'prev-anim-burn',
      'ripple': 'prev-anim-ripple',
      'flip': 'prev-anim-flip',
      'blur-focus': 'prev-anim-blur-focus',
      'elastic-wave': 'prev-anim-elastic',
      'drop-in': 'prev-anim-drop-in',
      'zoom-fade': 'prev-anim-zoom-fade',
      'type-snap': 'prev-anim-type-snap',
      'typewriter': 'prev-anim-typewriter',
      'glow-reveal': 'prev-anim-glow-reveal'
    };
    animPreviewText.classList.add(classMap[anim] || 'prev-anim-fade');
  }

  function initFeaturePreviewStage(deps) {
    const {
      tr,
      ambientGlowEnabledCheckbox,
      wordGlowEnabledCheckbox,
      autoEmojiEnabledCheckbox,
      elements = {}
    } = deps || {};

    const featurePreviewBadge = elements.featurePreviewBadge || (typeof document !== 'undefined' ? document.getElementById('featurePreviewBadge') : null);
    const featurePreviewCanvas = elements.featurePreviewCanvas || (typeof document !== 'undefined' ? document.getElementById('featurePreviewCanvas') : null);
    let activeFeaturePreviewId = 'combo';
    let activePreviewRow = null;
    let featureTypewriterTimer = null;

    function setActivePreviewRow(rowEl) {
      if (activePreviewRow && activePreviewRow !== rowEl && activePreviewRow.classList) {
        activePreviewRow.classList.remove('is-previewing');
      }
      activePreviewRow = rowEl || null;
      if (activePreviewRow && activePreviewRow.classList) {
        activePreviewRow.classList.add('is-previewing');
      }
    }

    function stopFeaturePreviewTimers() {
      if (featureTypewriterTimer) {
        clearInterval(featureTypewriterTimer);
        featureTypewriterTimer = null;
      }
    }

    function renderFeaturePreview(featureId) {
      if (!featurePreviewCanvas) return;
      stopFeaturePreviewTimers();
      activeFeaturePreviewId = featureId || 'combo';

      const labelMap = {
        useNativeTranslation: tr('lblUseNative') || 'Bypass Google (Instant)',
        voiceSyncExtension: tr('lblVoiceSyncExt') || 'Voice Sync (Extension)',
        voiceSyncYtInstant: tr('lblVoiceSyncYt') || 'Voice Sync (YT Instant)',
        subtitleDelayMs: tr('lblSubtitleDelay') || 'Subtitle Display Delay',
        isFreeFloating: tr('lblFreeFloating') || 'Free-Floating Mode',
        showHoverToolbar: tr('lblHoverToolbar') || 'Mini Hover Toolbar',
        pendingPulseEnabled: tr('lblPendingPulse') || 'Pending-Translation Pulse',
        showHistory: tr('lblShowHistory') || 'Show Subtitle History',
        ambientGlowEnabled: tr('lblAmbientGlow') || 'Dynamic Video Ambient Glow',
        wordGlowEnabled: tr('lblWordGlow') || 'Auto Word Glow & Highlight',
        autoEmojiEnabled: tr('lblAutoEmoji') || 'Auto Emoji (CapCut Style)',
        typewriterEffect: tr('lblTypewriter') || 'RPG Typewriter Effect',
        emotionDetection: tr('lblEmotion') || 'Auto Expressive Tone',
        mangaSfxEnabled: tr('lblMangaSfx') || 'Manga-style SFX'
      };

      if (featurePreviewBadge) {
        featurePreviewBadge.textContent = labelMap[activeFeaturePreviewId] || tr('lblFeaturePreview') || 'Hover any feature to preview';
      }

      switch (activeFeaturePreviewId) {
        case 'useNativeTranslation':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill"><span class="fp-instant-tag">0ms</span>Original YouTube CC (Instant)</div>';
          break;
        case 'voiceSyncExtension':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill"><span class="fp-instant-tag">Word Sync</span>Paced with speech &amp; smart hold</div>';
          break;
        case 'voiceSyncYtInstant':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill"><span class="fp-instant-tag">Cue Sync</span>0ms short lines &amp; smooth burst pacing</div>';
          break;
        case 'subtitleDelayMs': {
          const delaySelect = typeof document !== 'undefined' ? document.getElementById('subtitleDelayMs') : null;
          const rawVal = delaySelect ? String(delaySelect.value || '0') : '0';
          const tag = rawVal === '0' ? '0ms' : `+${Number(rawVal) / 1000}s`;
          featurePreviewCanvas.textContent = '';
          const pill = document.createElement('div');
          pill.className = 'fp-sub-pill';
          const tagEl = document.createElement('span');
          tagEl.className = 'fp-instant-tag';
          tagEl.textContent = tag;
          pill.appendChild(tagEl);
          pill.appendChild(document.createTextNode('Delays early CC to match speech'));
          featurePreviewCanvas.appendChild(pill);
          break;
        }
        case 'isFreeFloating':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill fp-floating-pill">Drag anywhere on screen</div>';
          break;
        case 'showHoverToolbar':
          featurePreviewCanvas.innerHTML = '<div class="fp-mini-toolbar"><span>A-</span><span>A+</span><span>|</span><b>Dual</b><span>|</span><span>Lock</span></div><div class="fp-sub-pill">Hover subtitle for quick controls</div>';
          break;
        case 'pendingPulseEnabled':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill">Translating next sentence...<span class="fp-pending-pulse"></span></div>';
          break;
        case 'showHistory':
          featurePreviewCanvas.innerHTML = '<div class="fp-history-box"><div class="fp-history-row"><span class="fp-history-ts">01:12</span><span>Hello everyone!</span></div><div class="fp-history-row"><span class="fp-history-ts">01:18</span><span>Click timestamp to jump</span></div></div>';
          break;
        case 'ambientGlowEnabled':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill fp-ambient-pill">Aura syncs with video colors</div>';
          break;
        case 'wordGlowEnabled':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill">Cleared at <span class="fp-glow-word">"100%"</span> speed!</div>';
          break;
        case 'autoEmojiEnabled':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill">Haha that was amazing!<span class="fp-emoji-pop">😂✨</span></div>';
          break;
        case 'typewriterEffect': {
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill"><span id="fpTypeText"></span><span class="fp-caret">▌</span></div>';
          const target = featurePreviewCanvas.querySelector('#fpTypeText');
          const fullText = 'Welcome to the RPG world...';
          let idx = 0;
          featureTypewriterTimer = setInterval(() => {
            idx += 1;
            if (target) target.textContent = fullText.slice(0, idx);
            if (idx >= fullText.length) stopFeaturePreviewTimers();
          }, 42);
          break;
        }
        case 'emotionDetection':
          featurePreviewCanvas.innerHTML = '<div class="fp-sub-pill fp-emotion-sing">♪ La la la~ Singing tone! ♪</div>';
          break;
        case 'mangaSfxEnabled': {
          featurePreviewCanvas.textContent = '';
          const sfx = document.createElement('span');
          sfx.className = 'fp-manga-sfx';
          sfx.textContent = 'ゴゴゴ!';
          const pill = document.createElement('div');
          pill.className = 'fp-sub-pill';
          pill.textContent = '[Thunder] Dramatic entrance!';
          featurePreviewCanvas.appendChild(sfx);
          featurePreviewCanvas.appendChild(pill);
          break;
        }
        default: {
          featurePreviewCanvas.textContent = '';
          const pill = document.createElement('div');
          pill.className = 'fp-sub-pill' + ((ambientGlowEnabledCheckbox && ambientGlowEnabledCheckbox.checked) ? ' fp-ambient-pill' : '');
          pill.appendChild(document.createTextNode('Live '));
          if (wordGlowEnabledCheckbox && wordGlowEnabledCheckbox.checked) {
            const wordEl = document.createElement('span');
            wordEl.className = 'fp-glow-word';
            wordEl.textContent = '"ImmerseTL"';
            pill.appendChild(wordEl);
          } else {
            pill.appendChild(document.createTextNode('ImmerseTL'));
          }
          pill.appendChild(document.createTextNode(' preview'));
          if (autoEmojiEnabledCheckbox && autoEmojiEnabledCheckbox.checked) {
            const emo = document.createElement('span');
            emo.className = 'fp-emoji-pop';
            emo.textContent = '✨';
            pill.appendChild(emo);
          }
          featurePreviewCanvas.appendChild(pill);
          break;
        }
      }
    }

    const featureIdsForPreview = [
      'useNativeTranslation', 'voiceSyncExtension', 'voiceSyncYtInstant', 'subtitleDelayMs',
      'isFreeFloating', 'showHoverToolbar', 'pendingPulseEnabled', 'showHistory',
      'ambientGlowEnabled', 'wordGlowEnabled', 'autoEmojiEnabled', 'typewriterEffect',
      'emotionDetection', 'mangaSfxEnabled'
    ];

    featureIdsForPreview.forEach((fid) => {
      const inputEl = typeof document !== 'undefined' ? document.getElementById(fid) : null;
      if (!inputEl) return;
      const cardEl = typeof inputEl.closest === 'function' ? inputEl.closest('.list-row, .setting-group') : null;
      const activate = () => {
        setActivePreviewRow(cardEl);
        renderFeaturePreview(fid);
      };
      if (cardEl && typeof cardEl.addEventListener === 'function') {
        cardEl.addEventListener('mouseenter', activate);
        cardEl.addEventListener('pointerenter', activate);
        cardEl.addEventListener('focusin', activate);
      }
      inputEl.addEventListener('change', activate);
    });

    return { renderFeaturePreview, stopFeaturePreviewTimers };
  }

  root.ImmerseTL_Popup.preview = {
    replayAnimationPreview,
    initFeaturePreviewStage
  };
})();
