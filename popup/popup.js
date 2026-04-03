document.getElementById('btn-wordlist').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/wordlist.html') });
});

document.getElementById('btn-settings').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings.html') });
});

// 顯示單字數量
chrome.storage.local.get('words', ({ words = [] }) => {
  const count = words.length;
  document.getElementById('word-count').textContent = count > 0
    ? `已收錄 ${count} 個單字`
    : '尚未收錄任何單字';
});
