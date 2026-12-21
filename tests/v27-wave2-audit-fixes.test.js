const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Wave 2 [S3-1, S3-5, S3-6]: overlay.js invisFxKey diff-guard, compact cinema scrim & stopPendingPulse on invalidation', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const common = require('../common.js');
    const makeEl = (tag = 'div') => {
      const classes = new Set();
      const props = {};
      return {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        isConnected: true,
        offsetWidth: 800,
        offsetHeight: 450,
        parentElement: null,
        children: [],
        innerHTML: '',
        style: {
          setProperty(k, v) { props[k] = String(v); },
          getPropertyValue(k) { return props[k] || ''; },
          removeProperty(k) { delete props[k]; }
        },
        classList: {
          add(...cs) { cs.forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          contains(c) { return classes.has(c); }
        },
        setAttribute() {},
        appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
        insertBefore(c, ref) {
          c.parentElement = this;
          const idx = this.children.indexOf(ref);
          if (idx >= 0) this.children.splice(idx, 0, c);
          else this.children.push(c);
          return c;
        },
        remove() {
          if (this.parentElement) {
            const i = this.parentElement.children.indexOf(this);
            if (i >= 0) this.parentElement.children.splice(i, 1);
            this.parentElement = null;
          }
          this.isConnected = false;
        },
        querySelector() { return null; },
        getBoundingClientRect: () => ({ top: 100, bottom: 400, width: 800, height: 60 })
      };
    };

    const player = makeEl('div');
    player.id = 'movie_player';
    const byId = new Map([['movie_player', player]]);
    global.document = {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      createElement: (tag) => {
        const el = makeEl(tag);
        Object.defineProperty(el, 'id', {
          get() { return this._id || ''; },
          set(v) { this._id = v; if (v) byId.set(v, this); }
        });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: (sel) => sel.includes('movie_player') ? player : null
    };
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: {
          ...common.DEFAULT_SETTINGS,
          subtitleTheme: 'invisible',
          invisibleOutlineWidth: 2,
          cinemaScrimEnabled: true,
          isFreeFloating: false
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    delete require.cache[require.resolve('../content/translation-trigger.js')];
    require('../content/overlay.js');
    const trigger = require('../content/translation-trigger.js');
    const ov = global.window.ImmerseTL.overlay;

    ov.create();
    ov.applyThemeAndStyles(false, false);
    assert.equal(ov.element.style.getPropertyValue('--itl-invis-stroke-width'), '4px');

    // [S3-1] Non-force applyThemeAndStyles MUST update --itl-invis-* when invisibleOutlineWidth changes
    global.window.ImmerseTL.settings.invisibleOutlineWidth = 4;
    ov.applyThemeAndStyles(false, false);
    assert.equal(ov.element.style.getPropertyValue('--itl-invis-stroke-width'), '8px');

    // [S3-5] Cinema Scrim mounts in normal player and hides automatically in compact player (<520px)
    const scrim = byId.get('itl-cinema-scrim');
    assert.ok(scrim && scrim.isConnected);
    player.offsetWidth = 360;
    ov.syncPlayerState();
    assert.equal(ov.element.classList.contains('itl-compact-player'), true);
    assert.equal(scrim.isConnected, false, 'Cinema scrim must hide in compact/miniplayer mode');

    // [S3-6] translation-trigger invalidation clears pending pulse class on overlay
    ov.element.classList.add('itl-pending-pulse');
    trigger.invalidateCurrentRequest();
    assert.equal(ov.element.classList.contains('itl-pending-pulse'), false);

    ov.element.classList.add('itl-pending-pulse');
    trigger.cancelPendingTranslation();
    assert.equal(ov.element.classList.contains('itl-pending-pulse'), false);

    ov.clear();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('Wave 2 [S3-3]: theme-renderer fixes vtuberPop dark color, Dual Mode multi-line accent, and CJK + ASCII colon', () => {
  const prevWindow = global.window;
  try {
    let lastIsLightArg = null;
    global.window = {
      ImmerseTL: { settings: { speakerColorEnabled: true } },
      ImmerseTL_Common: {
        getSpeakerColor: (_name, isLight) => {
          lastIsLightArg = isLight;
          return isLight ? '#1e293b' : '#38bdf8';
        }
      }
    };
    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const tr = require('../content/theme-renderer.js');

    // 1. vtuberPop uses dark-background speaker palette (isLight = false)
    const vtuberOut = tr.renderFinalSubtitle('<div class="yt-single-translation">Ann: Hello!</div>', 'Ann: Hello!', 'vtuberPop');
    assert.equal(lastIsLightArg, false);
    assert.ok(vtuberOut.includes('#38bdf8'));

    // 2. Dual Mode wraps BOTH romaji and translation speaker prefixes (flag g)
    const dualHtml = '<div class="yt-dual-romaji">Ann: Ohayou!</div><div class="yt-dual-translation">Ann: Good morning!</div>';
    const dualOut = tr.renderFinalSubtitle(dualHtml, 'Ann: Ohayou!', 'default');
    const matches = dualOut.match(/itl-inline-speaker/g) || [];
    assert.equal(matches.length, 2, 'Dual Mode must accent speaker on both tracks');

    // 3. CJK + ASCII colon ("ぺこら: Good morning!") works in standard accent AND strips cleanly in nameplate themes
    const cjkColonStd = tr.renderFinalSubtitle('<div class="yt-single-translation">ぺこら: Good morning!</div>', 'ぺこら: Good morning!', 'default');
    assert.ok(cjkColonStd.includes('<span class="itl-inline-speaker" style="color: #38bdf8 !important;">ぺこら:</span>'));

    const cjkColonVn = tr.renderFinalSubtitle('<div class="yt-single-translation">ぺこら: Good morning!</div>', 'ぺこら: Good morning!', 'vnClassic');
    assert.ok(cjkColonVn.includes('itl-vn-speaker'));
    assert.ok(cjkColonVn.includes('>ぺこら<'));
    assert.ok(!cjkColonVn.includes('ぺこら: Good morning!'), 'CJK + ASCII colon must be stripped from nameplate body');
    assert.ok(cjkColonVn.includes('Good morning!'));

    // 4. JP non-speaker guard in theme-renderer matches translator.js
    assert.equal(tr.extractSpeakerName('例えば「テスト」'), '');
    assert.equal(tr.extractSpeakerName('書いて「テスト」'), '');
    assert.equal(tr.extractSpeakerName('すいせい「おはよう！」'), 'すいせい');
  } finally {
    global.window = prevWindow;
  }
});

test('Wave 2 [S3-4]: applyRollingTailFade skips .itl-fallback-badge and .yt-auto-emoji nodes', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevNodeFilter = global.NodeFilter;
  try {
    global.NodeFilter = { SHOW_TEXT: 4 };
    const mainTextNode = {
      nodeValue: 'Hello world today',
      parentNode: {
        className: 'yt-single-translation',
        closest: () => null,
        replacedWith: null,
        replaceChild(newNode, oldNode) { this.replacedWith = { newNode, oldNode }; }
      }
    };
    const badgeTextNode = {
      nodeValue: '[Local]',
      parentNode: {
        className: 'itl-fallback-badge',
        closest: (sel) => sel.includes('itl-fallback-badge') ? {} : null,
        replacedWith: null,
        replaceChild(newNode, oldNode) { this.replacedWith = { newNode, oldNode }; }
      }
    };
    const mockSlot = { _textNodes: [mainTextNode, badgeTextNode] };
    const mockRoot = { querySelector: (sel) => sel === '.yt-single-translation' ? mockSlot : null };

    global.document = {
      createTreeWalker: () => {
        let idx = 0;
        return { nextNode: () => idx < mockSlot._textNodes.length ? mockSlot._textNodes[idx++] : null };
      },
      createDocumentFragment: () => ({ children: [], appendChild(c) { this.children.push(c); return c; } }),
      createTextNode: (t) => ({ nodeType: 3, textContent: t }),
      createElement: (tag) => ({ tagName: tag.toUpperCase(), className: '', textContent: '' })
    };
    global.window = { ImmerseTL: { settings: { animationLevel: 'full', typewriterEffect: false } } };

    delete require.cache[require.resolve('../content/overlay.js')];
    const overlay = require('../content/overlay.js');

    const wrapped = overlay.applyRollingTailFade(mockRoot, 'Hello world', 'Hello world today');
    assert.equal(wrapped, true);
    assert.ok(mainTextNode.parentNode.replacedWith, 'Main text tail should be wrapped');
    assert.equal(badgeTextNode.parentNode.replacedWith, null, 'Fallback badge text must NOT be wrapped');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.NodeFilter = prevNodeFilter;
  }
});

test('Wave 2 [S3-2, S3-3, S3-5]: styles.css guards compact/Shorts anchors, top rate-limit pill, gradient speaker & scrim z-index', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(css.includes('#yt-smart-translate-overlay.itl-anchor-above-hud:not(.itl-compact-player)'));
  assert.ok(css.includes('#yt-smart-translate-overlay.itl-anchor-top:not(.itl-compact-player)'));
  assert.ok(css.includes('#yt-smart-translate-overlay.itl-anchor-top:not(.itl-compact-player) .itl-rate-limit-pill'));
  assert.ok(css.includes('#yt-smart-translate-overlay.itl-text-gradient .itl-inline-speaker'));
  assert.match(css, /\.itl-cinema-scrim\s*\{[\s\S]*?z-index:\s*55;/);
});
