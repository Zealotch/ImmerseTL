// content/theme-renderer.js - Theme-specific HTML rendering structures

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {

  function renderModeInitial(mode, safeRaw, safeTarget, fontColor = '#ffffff', swapOrder = false) {
    if (mode === 'dual') {
      if (swapOrder) {
        return `<div class="yt-dual-translation yt-dual-swapped-top" style="color: ${fontColor} !important;">${safeTarget}</div><div class="yt-dual-romaji yt-dual-swapped-bottom" style="font-size: 0.7em; color: #aaa;">${safeRaw}</div>`;
      }
      return `<div class="yt-dual-romaji" style="font-size: 0.7em; color: #aaa;">${safeRaw}</div><div class="yt-dual-translation" style="color: ${fontColor} !important;">${safeTarget}</div>`;
    }
    return `<div class="yt-single-translation" style="color: ${fontColor} !important;">${safeTarget}</div>`;
  }

  function escapeSpeakerHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /**
   * Extracts speaker name from common subtitle prefixes:
   * - Japanese lenticular brackets: 【ぺこら】... / 【Peko】...
   * - Square brackets: [Ryuji]...
   * - Colon prefix: "Ann: ..." or "ぺこら：..."
   */
  function extractSpeakerName(rawText) {
    const trimmed = rawText ? rawText.trim() : '';
    if (!trimmed) return '';

    const match =
      trimmed.match(/^【([^】]+)】\s*[:：\-]?/) ||
      trimmed.match(/^\[([^\]]+)\]\s*[:：\-]?/) ||
      trimmed.match(/^([A-Z][a-zA-Z0-9\s]{0,20}):\s+/) ||
      trimmed.match(/^([^\s:：\[\]【】]{1,15})：\s*/);

    return match ? match[1].trim() : '';
  }

  /**
   * Strips leading speaker tag from rendered HTML (both direct strings and inside
   * wrapper divs like <div class="yt-single-translation">) so themes with dedicated
   * speaker nameplates or speech bubbles don't duplicate the speaker prefix.
   */
  const SPEAKER_TRACK_START = '(^|<div class="yt-(?:single|dual)-translation(?:\\s+[^"]*)?"[^>]*>|<div class="yt-dual-romaji(?:\\s+[^"]*)?"[^>]*>(?:<span[^>]*>)?)';
  const STRIP_SPEAKER_BRACKET_RE = new RegExp(`${SPEAKER_TRACK_START}\\s*<span class="yt-highlight-bracket">\\s*(?:\\[[^\\]]+\\]|【[^】]+】)\\s*<\\/span>\\s*[:：\\-]?\\s*`, 'gs');
  const STRIP_SPEAKER_PLAIN_RE = new RegExp(`${SPEAKER_TRACK_START}\\s*(?:【[^】]+】\\s*[:：\\-]?|\\[[^\\]]+\\]\\s*[:：\\-]?|[A-Z][a-zA-Z0-9\\s]{0,20}:\\s+|[^\\s:：\\[\\]【】<]{1,15}：\\s*)\\s*`, 'g');

  function stripLeadingSpeakerHtml(html) {
    if (!html) return '';
    return html
      .replace(STRIP_SPEAKER_BRACKET_RE, '$1')
      .replace(STRIP_SPEAKER_PLAIN_RE, '$1');
  }

  function resolveSpeakerColorStyle(speakerName, isLightTheme = false) {
    const speakerOn = !(ITL.settings && ITL.settings.speakerColorEnabled === false);
    if (!speakerOn || !speakerName) return '';
    const common = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (common && typeof common.getSpeakerColor === 'function') {
      const c = common.getSpeakerColor(speakerName, isLightTheme);
      if (c) return ` style="color: ${c} !important;"`;
    }
    return '';
  }

  function formatMedievalDialogue(innerHtml, rawText) {
    let speakerName = '';
    let contentHtml = innerHtml;
    const detected = extractSpeakerName(rawText);

    if (detected && detected.length <= 20) {
      const colorAttr = resolveSpeakerColorStyle(detected, false);
      speakerName = `<div class="itl-medieval-speaker"${colorAttr}>${escapeSpeakerHtml(detected)}</div>`;
      contentHtml = stripLeadingSpeakerHtml(contentHtml);
    }
    
    return `
      <div class="itl-medieval-wrapper itl-p5-motion">
        ${speakerName}
        <div class="itl-medieval-box">
          <div class="itl-medieval-corner top-left"></div>
          <div class="itl-medieval-corner top-right"></div>
          <div class="itl-medieval-corner bottom-left"></div>
          <div class="itl-medieval-corner bottom-right"></div>
          <div class="itl-medieval-text">${contentHtml}</div>
        </div>
      </div>
    `;
  }

  function formatMetaphorDialogue(innerHtml, rawText) {
    let speakerName = 'DIALOGUE';
    let contentHtml = innerHtml;
    const detected = extractSpeakerName(rawText);
    let speakerClass = 'itl-metaphor-speaker generic-dialogue';
    
    let colorAttr = '';
    if (detected && detected.length <= 20) {
      speakerName = escapeSpeakerHtml(detected);
      colorAttr = resolveSpeakerColorStyle(detected, true);
      speakerClass = 'itl-metaphor-speaker';
      contentHtml = stripLeadingSpeakerHtml(contentHtml);
    }
    return `
      <div class="itl-metaphor-wrapper itl-p5-motion">
        <div class="${speakerClass}"${colorAttr}>${speakerName}</div>
        <div class="itl-metaphor-box">
          <div class="itl-metaphor-bg"></div>
          <div class="itl-metaphor-text">${contentHtml}</div>
          
          <svg class="itl-metaphor-crosshair" viewBox="0 0 100 100" preserveAspectRatio="none">
            <line x1="60" y1="10" x2="40" y2="90" stroke="#fff" stroke-width="1.5" opacity="0.6"/>
            <circle cx="50" cy="50" r="10" stroke="#fff" stroke-width="1.5" fill="none" opacity="0.6"/>
            <circle cx="50" cy="50" r="2" fill="#fff" />
            <line x1="50" y1="50" x2="90" y2="50" stroke="#fff" stroke-width="1.5" opacity="0.8"/>
          </svg>
        </div>
      </div>
    `;
  }

  function formatWuwaDialogue(innerHtml, rawText = '') {
    let speakerHtml = '';
    let contentHtml = innerHtml;
    const detected = extractSpeakerName(rawText);
    if (detected && detected.length <= 20) {
      const colorAttr = resolveSpeakerColorStyle(detected, false);
      const inlineColor = colorAttr ? colorAttr.replace(/^\s*style="|"\s*$/g, '') : '';
      speakerHtml = `<div class="itl-wuwa-speaker" style="font-size:0.75em;font-weight:700;letter-spacing:0.06em;margin-bottom:2px;opacity:0.95;${inlineColor}">${escapeSpeakerHtml(detected)}</div>`;
      contentHtml = stripLeadingSpeakerHtml(contentHtml);
    }
    return `
      <div class="itl-wuwa-container">
        <div class="itl-wuwa-top-dec">
          <svg width="240" height="12" viewBox="0 0 240 12" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M 105 6 L 0 6" stroke="url(#itl-wuwa-fade-left)" stroke-width="1.5"/>
            <path d="M 135 6 L 240 6" stroke="url(#itl-wuwa-fade-right)" stroke-width="1.5"/>
            <path d="M 120 2 L 125 6 L 120 10 L 115 6 Z" fill="#ffffff" opacity="0.85"/>
            <circle cx="105" cy="6" r="1.5" fill="#ffffff" opacity="0.5"/>
            <circle cx="135" cy="6" r="1.5" fill="#ffffff" opacity="0.5"/>
            <defs>
              <linearGradient id="itl-wuwa-fade-left" x1="105" y1="6" x2="0" y2="6" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#ffffff" stop-opacity="0.8"/>
                <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
              </linearGradient>
              <linearGradient id="itl-wuwa-fade-right" x1="135" y1="6" x2="240" y2="6" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#ffffff" stop-opacity="0.8"/>
                <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        
        <div class="itl-wuwa-content">
          ${speakerHtml}${contentHtml}
        </div>
        
        <div class="itl-wuwa-bottom-dec">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M 3 8 L 12 19 L 21 8 L 17 6 L 12 13 L 7 6 Z" fill="#ffffff" opacity="0.8"/>
            <path d="M 12 2 L 15 6 L 12 10 L 9 6 Z" fill="#ffffff" opacity="0.9"/>
          </svg>
        </div>
      </div>
    `;
  }

  function formatP5Dialogue(innerHtml, rawText, fontColor = '#ffffff') {
    let cleanHtml = innerHtml;

    // Detect and strip speaker prefixes (e.g. "Ann: Hello", "[Ann] Hello", "【ぺこら】こんにちは")
    const detectedSpeaker = extractSpeakerName(rawText);
    if (detectedSpeaker && detectedSpeaker.length <= 20) {
      cleanHtml = stripLeadingSpeakerHtml(cleanHtml);
    }

    return `
      <div class="itl-p5-motion">
        <div class="itl-p5-dialog">
          <!-- Authentic Persona 5 3D Dialogue Frame with unified single-path stroke -->
          <svg class="itl-p5-frame" aria-hidden="true" viewBox="0 0 1000 140" preserveAspectRatio="none">
            <defs>
              <path id="itl-p5-bubble-path" d="M 70,12 L 960,18 L 985,70 L 955,128 L 65,132 L 20,108 L 50,95 L 5,60 L 45,50 L 10,10 Z" />
            </defs>
            
            <!-- 3D Black Extrusion Shadow Block Layers (Offset down-right) -->
            <use href="#itl-p5-bubble-path" fill="#000000" stroke="#000000" stroke-width="6" stroke-linejoin="miter" stroke-miterlimit="4" transform="translate(3, 3)" />
            <use href="#itl-p5-bubble-path" fill="#000000" stroke="#000000" stroke-width="6" stroke-linejoin="miter" stroke-miterlimit="4" transform="translate(6, 6)" />
            <use href="#itl-p5-bubble-path" fill="#000000" stroke="#000000" stroke-width="6" stroke-linejoin="miter" stroke-miterlimit="4" transform="translate(9, 9)" />
            
            <!-- Main Persona 5 Dialogue Body: Crisp uniform 6px white outline + deep black fill -->
            <use href="#itl-p5-bubble-path" fill="#0b0b0e" stroke="#ffffff" stroke-width="6" stroke-linejoin="miter" stroke-miterlimit="4" />
          </svg>
          
          <!-- White Shard Accent at Right Corner (Standalone unscaled) -->
          <svg class="itl-p5-shard" aria-hidden="true" viewBox="0 0 96 70" preserveAspectRatio="none">
            <path class="itl-p5-right-shard" fill="#ffffff" d="M 4,64 L 73,7 L 94,23 L 30,60 Z" />
          </svg>
          
          <div class="itl-p5-content">
            <div class="itl-p5-text" style="color: ${fontColor} !important;">${cleanHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  function formatVnClassicDialogue(innerHtml, rawText) {
    let speakerHtml = '';
    let contentHtml = innerHtml;
    const detected = extractSpeakerName(rawText);
    if (detected && detected.length <= 20) {
      const colorAttr = resolveSpeakerColorStyle(detected, false);
      speakerHtml = `<div class="itl-vn-speaker"${colorAttr}>${escapeSpeakerHtml(detected)}</div>`;
      contentHtml = stripLeadingSpeakerHtml(contentHtml);
    }
    return `<div class="itl-vn-wrapper">${speakerHtml}<div class="itl-vn-box"><div class="itl-vn-text">${contentHtml}</div></div></div>`;
  }

  function formatScifiTerminalDialogue(innerHtml, rawText = '') {
    let speakerHtml = '';
    let contentHtml = innerHtml;
    const detected = extractSpeakerName(rawText);
    if (detected && detected.length <= 20) {
      const colorAttr = resolveSpeakerColorStyle(detected, false);
      const inlineColor = colorAttr ? colorAttr.replace(/^\s*style="|"\s*$/g, '') : '';
      speakerHtml = `<div class="itl-scifi-speaker" style="font-size:0.72em;font-weight:700;letter-spacing:0.08em;margin-bottom:2px;${inlineColor}">&gt; ${escapeSpeakerHtml(detected)}</div>`;
      contentHtml = stripLeadingSpeakerHtml(contentHtml);
    }
    return `<div class="itl-scifi-box">${speakerHtml}<div class="itl-scifi-text">${contentHtml}</div></div>`;
  }

  function formatMangaBubbleDialogue(innerHtml, rawText, fontColor = '#111111') {
    let speakerHtml = '';
    let contentHtml = innerHtml;
    const detected = extractSpeakerName(rawText);
    if (detected && detected.length <= 20) {
      const colorAttr = resolveSpeakerColorStyle(detected, true);
      speakerHtml = `<div class="itl-manga-speaker"${colorAttr}>${escapeSpeakerHtml(detected)}</div>`;
      contentHtml = stripLeadingSpeakerHtml(contentHtml);
    }
    return `<div class="itl-manga-bubble" style="color: ${fontColor} !important;">${speakerHtml}<div class="itl-manga-text">${contentHtml}</div></div>`;
  }

  function renderFinalSubtitle(htmlContent, rawText, theme = 'default', options = {}) {
    if (theme === 'comicHeist') {
      return formatP5Dialogue(htmlContent, rawText, options.fontColor);
    } else if (theme === 'wuwa') {
      return formatWuwaDialogue(htmlContent, rawText);
    } else if (theme === 'metaphor') {
      return formatMetaphorDialogue(htmlContent, rawText);
    } else if (theme === 'medieval') {
      return formatMedievalDialogue(htmlContent, rawText);
    } else if (theme === 'vnClassic') {
      return formatVnClassicDialogue(htmlContent, rawText);
    } else if (theme === 'scifiTerminal') {
      return formatScifiTerminalDialogue(htmlContent, rawText);
    } else if (theme === 'mangaBubble') {
      return formatMangaBubbleDialogue(htmlContent, rawText, options.fontColor);
    }
    return htmlContent;
  }

  ITL.themeRenderer = {
    renderModeInitial: renderModeInitial,
    renderFinalSubtitle: renderFinalSubtitle,
    formatMedievalDialogue: formatMedievalDialogue,
    formatMetaphorDialogue: formatMetaphorDialogue,
    formatWuwaDialogue: formatWuwaDialogue,
    formatP5Dialogue: formatP5Dialogue
  };

  // Export for testing
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      renderModeInitial,
      renderFinalSubtitle,
      formatMedievalDialogue,
      formatMetaphorDialogue,
      formatWuwaDialogue,
      formatP5Dialogue
    };
  }
})(window.ImmerseTL);
