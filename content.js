// ITS - Content Script
// 矩形選取、截圖裁切、翻譯彈窗

(function () {
  // 首次注入時註冊訊息監聽器
  if (!window.__itsInjected) {
    window.__itsInjected = true;

    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.action === 'startCapture') activateSelectionMode();
      if (msg.action === 'showTranslation') showPopup(msg.data, msg.position);
      if (msg.action === 'showError') showErrorPopup(msg.text);
    });
  }

  // 每次注入都自動啟動選取模式
  activateSelectionMode();

  function activateSelectionMode() {
    // 移除既有的覆蓋層
    removeElement('its-overlay');
    removeElement('its-popup');
    removeElement('its-loading');

    // 建立全頁覆蓋層
    const overlay = document.createElement('div');
    overlay.id = 'its-overlay';
    document.body.appendChild(overlay);

    // 建立選取矩形
    const selRect = document.createElement('div');
    selRect.id = 'its-selection-rect';
    overlay.appendChild(selRect);

    // 提示文字
    const hint = document.createElement('div');
    hint.id = 'its-hint';
    hint.textContent = '拖曳滑鼠選取要翻譯的區域，按 ESC 取消';
    overlay.appendChild(hint);

    let startX, startY, isDrawing = false;

    overlay.addEventListener('mousedown', (e) => {
      isDrawing = true;
      startX = e.clientX;
      startY = e.clientY;
      selRect.style.left = startX + 'px';
      selRect.style.top = startY + 'px';
      selRect.style.width = '0px';
      selRect.style.height = '0px';
      selRect.style.display = 'block';
      hint.style.display = 'none';
    });

    overlay.addEventListener('mousemove', (e) => {
      if (!isDrawing) return;
      const x = Math.min(e.clientX, startX);
      const y = Math.min(e.clientY, startY);
      const w = Math.abs(e.clientX - startX);
      const h = Math.abs(e.clientY - startY);
      selRect.style.left = x + 'px';
      selRect.style.top = y + 'px';
      selRect.style.width = w + 'px';
      selRect.style.height = h + 'px';
    });

    overlay.addEventListener('mouseup', (e) => {
      if (!isDrawing) return;
      isDrawing = false;

      const rect = {
        x: parseInt(selRect.style.left),
        y: parseInt(selRect.style.top),
        width: parseInt(selRect.style.width),
        height: parseInt(selRect.style.height)
      };

      overlay.remove();

      // 太小則忽略
      if (rect.width < 10 || rect.height < 10) return;

      captureAndCrop(rect);
    });

    // ESC 取消
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        overlay.remove();
        document.removeEventListener('keydown', escHandler);
      }
    };
    document.addEventListener('keydown', escHandler);
  }

  // 截圖並裁切選取區域
  async function captureAndCrop(rect) {
    showLoading(rect);

    try {
      // 請求 background 截取可見頁面
      const response = await chrome.runtime.sendMessage({ action: 'captureTab' });
      if (!response || !response.dataUrl) {
        showErrorPopup('截圖失敗，請重試');
        return;
      }

      const dpr = window.devicePixelRatio || 1;

      // 裁切截圖
      const img = new Image();
      img.src = response.dataUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = document.createElement('canvas');
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(
        img,
        rect.x * dpr, rect.y * dpr,
        rect.width * dpr, rect.height * dpr,
        0, 0,
        rect.width * dpr, rect.height * dpr
      );

      const croppedDataUrl = canvas.toDataURL('image/png');

      // 傳送裁切圖片給 background 處理
      chrome.runtime.sendMessage({
        action: 'processScreenshot',
        imageDataUrl: croppedDataUrl,
        position: {
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height
        }
      });
    } catch (err) {
      removeElement('its-loading');
      showErrorPopup('截圖處理失敗：' + err.message);
    }
  }

  // 顯示載入中動畫
  function showLoading(rect) {
    removeElement('its-loading');
    const loading = document.createElement('div');
    loading.id = 'its-loading';
    loading.innerHTML = `
      <div class="its-loading-spinner"></div>
      <div class="its-loading-text">翻譯中...</div>
    `;
    loading.style.left = (rect.x + rect.width / 2) + 'px';
    loading.style.top = (rect.y + rect.height + 10) + 'px';
    document.body.appendChild(loading);
  }

  // 顯示翻譯彈窗
  function showPopup(data, position) {
    removeElement('its-loading');
    removeElement('its-popup');

    const popup = document.createElement('div');
    popup.id = 'its-popup';
    popup.innerHTML = `
      <div class="its-popup-header">
        <div class="its-popup-title-row">
          <span class="its-popup-word">${escapeHTML(data.word)}</span>
          <span class="its-popup-pos">${escapeHTML(data.partOfSpeech)}</span>
        </div>
        <button class="its-popup-close" title="關閉">&times;</button>
      </div>
      <div class="its-popup-translation">${escapeHTML(data.translation)}</div>
      <div class="its-popup-divider"></div>
      <div class="its-popup-example">
        <div class="its-popup-example-label">例句</div>
        <div class="its-popup-example-en">${escapeHTML(data.exampleSentence)}</div>
        <div class="its-popup-example-zh">${escapeHTML(data.exampleTranslation)}</div>
      </div>
      <div class="its-popup-footer">
        <span class="its-popup-saved">✓ 已儲存至單字本</span>
      </div>
    `;

    // 定位：保持在視窗內
    const popupWidth = 340;
    let left = position.x - popupWidth / 2;
    let top = position.y + 12;

    if (left < 10) left = 10;
    if (left + popupWidth > window.innerWidth - 10) left = window.innerWidth - popupWidth - 10;
    if (top + 250 > window.innerHeight) top = position.y - 260;

    popup.style.left = left + 'px';
    popup.style.top = top + 'px';

    document.body.appendChild(popup);

    // 關閉按鈕
    popup.querySelector('.its-popup-close').addEventListener('click', (e) => {
      e.stopPropagation();
      popup.remove();
    });

    // 點擊外部關閉
    setTimeout(() => {
      document.addEventListener('click', function handler(e) {
        if (!popup.contains(e.target)) {
          popup.remove();
          document.removeEventListener('click', handler);
        }
      });
    }, 100);
  }

  // 顯示錯誤彈窗
  function showErrorPopup(text) {
    removeElement('its-loading');
    removeElement('its-popup');

    const popup = document.createElement('div');
    popup.id = 'its-popup';
    popup.classList.add('its-popup-error');
    popup.innerHTML = `
      <div class="its-popup-header">
        <span class="its-popup-error-icon">⚠️</span>
        <span class="its-popup-error-text">${escapeHTML(text)}</span>
        <button class="its-popup-close" title="關閉">&times;</button>
      </div>
    `;
    popup.style.left = '50%';
    popup.style.top = '20%';
    popup.style.transform = 'translateX(-50%)';
    document.body.appendChild(popup);

    popup.querySelector('.its-popup-close').addEventListener('click', () => popup.remove());
    setTimeout(() => popup.remove(), 5000);
  }

  // 工具函式
  function removeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }
})();
