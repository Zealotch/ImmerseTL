// content/drag.js - Drag and drop functionality for Subtitle and History Overlay

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const DRAG_MARGIN_PX = 8;

  function calculateClampBounds(containerRect, elementRect, margin = DRAG_MARGIN_PX) {
    const startLeft = elementRect.left;
    const startTop = elementRect.top;
    const startWidth = elementRect.width;
    const startHeight = elementRect.height;

    let minDx = (containerRect.left + margin) - startLeft;
    let maxDx = (containerRect.width - margin - startWidth) - (startLeft - containerRect.left);
    let minDy = (containerRect.top + margin) - startTop;
    let maxDy = (containerRect.height - margin - startHeight) - (startTop - containerRect.top);

    // If element is wider or taller than container, clamp safely to left/top margin without inversion
    if (minDx > maxDx) {
      const clampedX = (containerRect.left + margin) - startLeft;
      minDx = clampedX;
      maxDx = clampedX;
    }
    if (minDy > maxDy) {
      const clampedY = (containerRect.top + margin) - startTop;
      minDy = clampedY;
      maxDy = clampedY;
    }

    return { minDx, maxDx, minDy, maxDy };
  }

  function makeDraggable(element, handleElement, storageXKey, storageYKey) {
    if (!element || !handleElement) return;

    const CENTER_SNAP_PX = 8;
    const MOVE_THRESHOLD_PX = 2;
    let isDragging = false;
    let didMove = false;
    let activeCaptureTarget = null;
    let startX, startY, initialX = 0, initialY = 0;
    let startLeft = 0, startTop = 0, startWidth = 0, startHeight = 0;
    let cachedBounds = null;

    handleElement.addEventListener('pointerdown', (e) => {
      // Ignore right-click / middle-click so context menu & selection stay natural
      if (e && typeof e.button === 'number' && e.button !== 0) {
        return;
      }
      const target = e && e.target;
      if (target) {
        const tag = target.tagName ? target.tagName.toLowerCase() : '';
        if (
          tag === 'button' ||
          tag === 'input' ||
          (typeof target.closest === 'function' && (
            target.closest('button') ||
            target.closest('.itl-mini-toolbar') ||
            target.closest('.itl-rate-limit-pill')
          ))
        ) {
          return;
        }
      }
      const isShortsDrag = storageXKey === 'dragX' && Boolean(element.classList && element.classList.contains('itl-shorts-mode'));
      if (isShortsDrag && ITL.settings && ITL.settings.isShortsPositionLocked) {
        return;
      }
      if (!isShortsDrag && storageXKey === 'dragX' && ITL.settings && ITL.settings.isPositionLocked) {
        return;
      }
      
      isDragging = true;
      didMove = false;
      activeCaptureTarget = (typeof handleElement.setPointerCapture === 'function')
        ? handleElement
        : ((e.target && typeof e.target.setPointerCapture === 'function') ? e.target : null);
      try {
        if (activeCaptureTarget) {
          activeCaptureTarget.setPointerCapture(e.pointerId);
        }
      } catch (err) {}
      startX = e.clientX;
      startY = e.clientY;
      
      const rect = element.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      startWidth = rect.width || element.offsetWidth;
      startHeight = rect.height || element.offsetHeight;
      
      const style = window.getComputedStyle(element);
      initialX = parseFloat(style.getPropertyValue('--drag-x')) || 0;
      initialY = parseFloat(style.getPropertyValue('--drag-y')) || 0;
      
      const computeDragBounds = () => {
        const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
        const isViewportFixed = isFree || element.style.position === 'fixed' || element.parentElement === document.body;
        let containerRect;
        if (isViewportFixed) {
          containerRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
        } else {
          const parentPlayer = (element.parentElement && element.parentElement !== document.body && typeof element.parentElement.getBoundingClientRect === 'function')
            ? element.parentElement
            : ((typeof document !== 'undefined') ? (document.querySelector('.html5-video-player') || document.querySelector('#movie_player') || document.body) : null);
          containerRect = parentPlayer ? parentPlayer.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth || 854, height: window.innerHeight || 480 };
        }
        return calculateClampBounds(containerRect, {
          left: startLeft,
          top: startTop,
          width: startWidth,
          height: startHeight
        }, DRAG_MARGIN_PX);
      };
      cachedBounds = computeDragBounds();
      
      element.style.transition = 'none';
    });

    handleElement.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) >= MOVE_THRESHOLD_PX || Math.abs(dy) >= MOVE_THRESHOLD_PX) {
        didMove = true;
      }
      
      const bounds = cachedBounds || { minDx: -Infinity, maxDx: Infinity, minDy: -Infinity, maxDy: Infinity };
      
      const boundedDx = Math.max(bounds.minDx, Math.min(bounds.maxDx, dx));
      const boundedDy = Math.max(bounds.minDy, Math.min(bounds.maxDy, dy));
      
      let newX = initialX + boundedDx;
      const newY = initialY + boundedDy;

      // Gentle magnetic center-snap for the subtitle overlay so users can re-center effortlessly
      if (storageXKey === 'dragX' && Math.abs(newX) <= CENTER_SNAP_PX) {
        newX = 0;
      }
      
      element.style.setProperty('--drag-x', Math.round(newX) + 'px');
      element.style.setProperty('--drag-y', Math.round(newY) + 'px');
    });

    const finishDrag = (e, shouldPersist) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        const relTarget = activeCaptureTarget || (e && e.target);
        if (relTarget && typeof relTarget.releasePointerCapture === 'function') {
          relTarget.releasePointerCapture(e.pointerId);
        }
      } catch (err) {}
      activeCaptureTarget = null;
      element.style.transition = '';

      if (!shouldPersist) {
        if (didMove) {
          element.style.setProperty('--drag-x', Math.round(initialX) + 'px');
          element.style.setProperty('--drag-y', Math.round(initialY) + 'px');
        }
        return;
      }
      if (!didMove) return;
      
      const finalX = parseFloat(element.style.getPropertyValue('--drag-x')) || 0;
      const finalY = parseFloat(element.style.getPropertyValue('--drag-y')) || 0;
      const isShortsDrag = storageXKey === 'dragX' && Boolean(element.classList && element.classList.contains('itl-shorts-mode'));
      const isFullscreenDrag = !isShortsDrag && storageXKey === 'dragX' && Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      const saveXKey = isShortsDrag ? 'shortsDragX' : (isFullscreenDrag ? 'fullscreenDragX' : storageXKey);
      const saveYKey = isShortsDrag ? 'shortsDragY' : (isFullscreenDrag ? 'fullscreenDragY' : storageYKey);

      if (ITL.settings) {
        ITL.settings[saveXKey] = finalX;
        ITL.settings[saveYKey] = finalY;
      }
      
      let storageData = {};
      storageData[saveXKey] = finalX;
      storageData[saveYKey] = finalY;
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local) {
        try {
          chrome.storage.local.set(storageData);
        } catch (err) {}
      }
    };

    handleElement.addEventListener('pointerup', (e) => finishDrag(e, true));
    handleElement.addEventListener('pointercancel', (e) => finishDrag(e, false));
    handleElement.addEventListener('lostpointercapture', (e) => finishDrag(e, true));
  }

  ITL.makeDraggable = makeDraggable;
  ITL.calculateClampBounds = calculateClampBounds;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      makeDraggable,
      calculateClampBounds
    };
  }
})(window.ImmerseTL);
