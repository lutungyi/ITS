// ITS - Intelligent Translation Selector
// Background Service Worker

// 安裝時建立右鍵選單
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'its-capture',
    title: '📸 ITS 截圖翻譯',
    contexts: ['page', 'selection', 'image']
  });
});

// 快捷鍵監聽
chrome.commands.onCommand.addListener((command) => {
  if (command === 'activate-capture') {
    injectAndActivate();
  }
});

// 右鍵選單監聽
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'its-capture') {
    injectAndActivate(tab.id);
  }
});

// 注入 content script 並啟動選取模式
async function injectAndActivate(tabId) {
  if (!tabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id;
  }

  try {
    // 先嘗試發送訊息（若 content script 已注入）
    try {
      await chrome.tabs.sendMessage(tabId, { action: 'startCapture' });
      return; // 訊息發送成功，content script 已存在
    } catch {
      // content script 尚未注入，繼續注入
    }

    await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    // content.js 注入後會自動啟動選取模式，不需再 sendMessage
  } catch (err) {
    console.error('ITS: 無法注入內容腳本', err);
  }
}

// 訊息處理
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'captureTab') {
    chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
      sendResponse({ dataUrl });
    });
    return true;
  }

  if (message.action === 'processScreenshot') {
    handleScreenshot(message.imageDataUrl, sender.tab.id, message.position);
    return true;
  }
});

// 處理截圖：呼叫 API 並儲存結果
async function handleScreenshot(imageDataUrl, tabId, position) {
  const { apiKey } = await chrome.storage.local.get('apiKey');
  if (!apiKey) {
    chrome.tabs.sendMessage(tabId, {
      action: 'showError',
      text: '請先在設定頁面填寫 Google API Key'
    });
    return;
  }

  try {
    const result = await callGemini(apiKey, imageDataUrl);
    await saveWord(result);
    chrome.tabs.sendMessage(tabId, {
      action: 'showTranslation',
      data: result,
      position
    });
  } catch (err) {
    console.error('ITS: API 呼叫失敗', err);
    chrome.tabs.sendMessage(tabId, {
      action: 'showError',
      text: `翻譯失敗：${err.message}`
    });
  }
}

// 呼叫 Google Gemini API（Vision）
async function callGemini(apiKey, dataUrl) {
  // 從 data URL 擷取 base64 資料（去掉 data:image/png;base64, 前綴）
  const base64Data = dataUrl.split(',')[1];

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            {
              text: `請辨識這張截圖中的英文單字或片語，然後提供以下資訊。請嚴格按照 JSON 格式回傳，不要包含其他內容：
{
  "word": "辨識出的英文單字或片語",
  "translation": "繁體中文翻譯",
  "partOfSpeech": "詞性（如 n. / v. / adj. / adv. / phrase 等）",
  "exampleSentence": "一個包含該單字的英文例句",
  "exampleTranslation": "該例句的繁體中文翻譯"
}
如果截圖中有多個單字，請只辨識最主要、最顯眼的那個單字或片語。`
            },
            {
              inline_data: {
                mime_type: 'image/png',
                data: base64Data
              }
            }
          ]
        }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 300,
          responseMimeType: 'application/json'
        }
      })
    }
  );

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const msg = errData.error?.message || `API 錯誤 (${response.status})`;
    throw new Error(msg);
  }

  const data = await response.json();
  const content = data.candidates[0].content.parts[0].text;
  // 從回應中擷取第一個 JSON 物件
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('無法從 AI 回應中解析翻譯結果');
  return JSON.parse(match[0]);
}

// 儲存單字到本機
async function saveWord(wordData) {
  const { words = [] } = await chrome.storage.local.get('words');
  const newWord = {
    id: Date.now().toString(),
    ...wordData,
    pinned: false,
    pinnedAt: null,
    createdAt: Date.now()
  };
  words.unshift(newWord);
  await chrome.storage.local.set({ words });
}
