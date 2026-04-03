const apikeyInput = document.getElementById('apikey');
const btnToggle = document.getElementById('btn-toggle');
const btnSave = document.getElementById('btn-save');
const statusEl = document.getElementById('status');

// 載入已儲存的 API Key
chrome.storage.local.get('apiKey', ({ apiKey }) => {
  if (apiKey) apikeyInput.value = apiKey;
});

// 顯示/隱藏切換
btnToggle.addEventListener('click', () => {
  const isPassword = apikeyInput.type === 'password';
  apikeyInput.type = isPassword ? 'text' : 'password';
  btnToggle.textContent = isPassword ? '🙈' : '👁️';
});

// 儲存
btnSave.addEventListener('click', () => {
  const key = apikeyInput.value.trim();

  if (!key) {
    showStatus('請輸入 API Key', 'error');
    return;
  }

  if (!key.startsWith('AIza')) {
    showStatus('API Key 格式不正確（應以 AIza 開頭）', 'error');
    return;
  }

  chrome.storage.local.set({ apiKey: key }, () => {
    showStatus('✓ 已儲存成功', 'success');
  });
});

function showStatus(text, type) {
  statusEl.textContent = text;
  statusEl.className = 'settings-status ' + type;
  if (type === 'success') {
    setTimeout(() => { statusEl.textContent = ''; }, 3000);
  }
}
