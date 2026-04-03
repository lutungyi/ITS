const gridEl = document.getElementById('wl-grid');
const emptyEl = document.getElementById('wl-empty');
const countEl = document.getElementById('wl-count');
const searchEl = document.getElementById('wl-search');
const sortEl = document.getElementById('wl-sort');

let allWords = [];

// 載入單字
function loadWords() {
  chrome.storage.local.get('words', ({ words = [] }) => {
    allWords = words;
    renderFiltered();
  });
}

// 依搜尋條件渲染
function renderFiltered() {
  const query = searchEl.value.trim().toLowerCase();
  let filtered = allWords;
  if (query) {
    filtered = allWords.filter(w =>
      w.word.toLowerCase().includes(query) ||
      w.translation.includes(query)
    );
  }
  renderCards(filtered);
}

// 排序並渲染卡片
function renderCards(words) {
  const pinned = words.filter(w => w.pinned);
  const unpinned = words.filter(w => !w.pinned);

  // 置頂卡片固定依 pinnedAt 降序
  pinned.sort((a, b) => (b.pinnedAt || 0) - (a.pinnedAt || 0));

  // 未置頂卡片依選擇的排序方式
  const sortMode = sortEl.value;
  if (sortMode === 'alpha') {
    unpinned.sort((a, b) => a.word.localeCompare(b.word, 'en', { sensitivity: 'base' }));
  } else if (sortMode === 'random') {
    for (let i = unpinned.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [unpinned[i], unpinned[j]] = [unpinned[j], unpinned[i]];
    }
  } else {
    unpinned.sort((a, b) => b.createdAt - a.createdAt);
  }

  const sorted = [...pinned, ...unpinned];

  // 更新計數
  countEl.textContent = `${allWords.length} 個單字`;

  if (sorted.length === 0) {
    gridEl.innerHTML = '';
    emptyEl.style.display = 'block';
    return;
  }

  emptyEl.style.display = 'none';
  gridEl.innerHTML = sorted.map(w => createCardHTML(w)).join('');

  // 綁定事件
  gridEl.querySelectorAll('.wl-card-btn.pin').forEach(btn => {
    btn.addEventListener('click', () => togglePin(btn.dataset.id));
  });
  gridEl.querySelectorAll('.wl-card-btn.delete').forEach(btn => {
    btn.addEventListener('click', () => deleteWord(btn.dataset.id));
  });
}

function createCardHTML(w) {
  const date = new Date(w.createdAt).toLocaleDateString('zh-TW', {
    year: 'numeric', month: 'short', day: 'numeric'
  });
  const pinIcon = w.pinned ? '📌' : '📍';
  const pinLabel = w.pinned ? '取消置頂' : '置頂';
  const pinnedClass = w.pinned ? 'pinned' : '';
  const pinActiveClass = w.pinned ? 'pin-active' : '';

  return `
    <div class="wl-card ${pinnedClass}">
      <div class="wl-card-top">
        <span class="wl-card-word">${escapeHTML(w.word)}</span>
        <span class="wl-card-pos">${escapeHTML(w.partOfSpeech)}</span>
      </div>
      <div class="wl-card-translation">${escapeHTML(w.translation)}</div>
      <div class="wl-card-example-label">例句</div>
      <div class="wl-card-example-en">${escapeHTML(w.exampleSentence)}</div>
      <div class="wl-card-example-zh">${escapeHTML(w.exampleTranslation)}</div>
      <div class="wl-card-actions">
        <button class="wl-card-btn pin ${pinActiveClass}" data-id="${w.id}">
          ${pinIcon} ${pinLabel}
        </button>
        <button class="wl-card-btn delete" data-id="${w.id}">
          🗑️ 刪除
        </button>
      </div>
      <div class="wl-card-date">${date}</div>
    </div>
  `;
}

// 置頂 / 取消置頂
async function togglePin(wordId) {
  const { words = [] } = await chrome.storage.local.get('words');
  const word = words.find(w => w.id === wordId);
  if (word) {
    word.pinned = !word.pinned;
    word.pinnedAt = word.pinned ? Date.now() : null;
    await chrome.storage.local.set({ words });
    allWords = words;
    renderFiltered();
  }
}

// 刪除單字
async function deleteWord(wordId) {
  if (!confirm('確定要刪除這個單字嗎？')) return;
  let { words = [] } = await chrome.storage.local.get('words');
  words = words.filter(w => w.id !== wordId);
  await chrome.storage.local.set({ words });
  allWords = words;
  renderFiltered();
}

// 搜尋與排序
searchEl.addEventListener('input', renderFiltered);
sortEl.addEventListener('change', renderFiltered);

// HTML 跳脫
function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// 初始載入
loadWords();
