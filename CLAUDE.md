# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ITS (Intelligent Translation Selector) is a Chrome Extension (Manifest V3) that lets users screenshot-select English words on any webpage, OCR + translate them to Traditional Chinese via Google Gemini API, and save them to a local vocabulary book.

## Architecture

**No build step.** Pure vanilla HTML/CSS/JS — load the project folder directly in `chrome://extensions` as an unpacked extension.

### Message Flow

The extension uses a three-part architecture with async message passing:

1. **background.js** (Service Worker) — central hub. Handles keyboard shortcut (`chrome.commands`) and context menu events, injects content script on-demand via `chrome.scripting.executeScript`, captures visible tab screenshot (`chrome.tabs.captureVisibleTab`), calls Gemini Vision API, and manages `chrome.storage.local`.

2. **content.js** (injected into active tab) — draws a full-page overlay for rectangle selection, crops the screenshot using canvas (must account for `devicePixelRatio`), and renders the translation popup. Uses `window.__itsInjected` flag to register the message listener only once while auto-activating on every injection.

3. **popup/** — extension icon popup with navigation buttons to wordlist and settings pages.

### Critical Flow: Shortcut → Translation

```
background receives command → tries sendMessage (if content script exists) → falls back to inject content.js
→ content.js auto-activates overlay → user draws rectangle → mouseup triggers captureAndCrop()
→ content sends 'captureTab' to background → background returns full-page PNG dataUrl
→ content crops with canvas (coords × devicePixelRatio) → sends 'processScreenshot' to background
→ background calls Gemini 2.5 Flash Vision API → parses JSON → saves word → sends result to content
→ content shows translation popup
```

### Storage Schema

Words are stored in `chrome.storage.local` under key `words` as an array. API key stored under `apiKey`.

```js
{ id, word, translation, partOfSpeech, exampleSentence, exampleTranslation, pinned, pinnedAt, createdAt }
```

## Key Technical Decisions

- **On-demand injection**: content script is NOT statically declared in manifest — injected only when user triggers capture. This avoids running on every page.
- **captureVisibleTab + canvas crop**: chosen over html2canvas for reliability and zero dependencies. DPR scaling is critical — all crop coordinates must be multiplied by `window.devicePixelRatio`.
- **Gemini `responseMimeType: 'application/json'`**: forces structured JSON output. Response parsing uses regex `/{[\s\S]*}/` extraction as fallback.
- **All injected CSS classes use `its-` prefix** to avoid collision with host page styles.

## Development

Load as unpacked extension at `chrome://extensions` with Developer Mode enabled. After code changes, click the reload button on the extension card. For content script changes on an already-open tab, also refresh that tab.

## UI Language

All user-facing text is in **Traditional Chinese (繁體中文)**.
