/**
 * LinguaFlow — Translation App
 * Uses MyMemory Translation API (free, no key required)
 */

(function () {
    'use strict';

    // ===== DOM Elements =====
    const $ = (sel) => document.querySelector(sel);
    const sourceLang = $('#source-lang');
    const targetLang = $('#target-lang');
    const sourceText = $('#source-text');
    const targetText = $('#target-text');
    const translateBtn = $('#translate-btn');
    const swapBtn = $('#swap-languages');
    const charCount = $('#char-count');
    const detectedLang = $('#detected-lang');
    const themeToggle = $('#theme-toggle');
    const historyToggle = $('#history-toggle');
    const historyPanel = $('#history-panel');
    const historyList = $('#history-list');
    const historyEmpty = $('#history-empty');
    const historyBadge = $('#history-badge');
    const clearHistoryBtn = $('#clear-history');
    const sourceSpeakBtn = $('#source-speak');
    const targetSpeakBtn = $('#target-speak');
    const sourceCopyBtn = $('#source-copy');
    const targetCopyBtn = $('#target-copy');
    const sourceClearBtn = $('#source-clear');
    const toast = $('#toast');

    const MAX_CHARS = 5000;
    let debounceTimer = null;
    let history = [];
    let overlay = null;

    // ===== Language name mapping =====
    const LANG_NAMES = {
        'auto': 'Auto Detect', 'en': 'English', 'es': 'Spanish', 'fr': 'French',
        'de': 'German', 'it': 'Italian', 'pt': 'Portuguese', 'ru': 'Russian',
        'ja': 'Japanese', 'ko': 'Korean', 'zh-CN': 'Chinese (Simplified)',
        'zh-TW': 'Chinese (Traditional)', 'ar': 'Arabic', 'hi': 'Hindi',
        'tr': 'Turkish', 'nl': 'Dutch', 'pl': 'Polish', 'sv': 'Swedish',
        'fi': 'Finnish', 'da': 'Danish', 'no': 'Norwegian', 'uk': 'Ukrainian',
        'el': 'Greek', 'cs': 'Czech', 'th': 'Thai', 'vi': 'Vietnamese'
    };

    // ===== Initialize =====
    function init() {
        loadTheme();
        loadHistory();
        createOverlay();
        bindEvents();
        updateCharCount();
    }

    // ===== Event Bindings =====
    function bindEvents() {
        // Translation
        translateBtn.addEventListener('click', handleTranslate);
        sourceText.addEventListener('input', handleInput);
        sourceText.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                handleTranslate();
            }
        });

        // Language controls
        swapBtn.addEventListener('click', handleSwap);

        // Action buttons
        sourceSpeakBtn.addEventListener('click', () => speak(sourceText.value, sourceLang.value));
        targetSpeakBtn.addEventListener('click', () => speak(getTargetTextContent(), targetLang.value));
        sourceCopyBtn.addEventListener('click', () => copyToClipboard(sourceText.value, 'Source text copied!'));
        targetCopyBtn.addEventListener('click', () => copyToClipboard(getTargetTextContent(), 'Translation copied!'));
        sourceClearBtn.addEventListener('click', handleClear);

        // Theme
        themeToggle.addEventListener('click', toggleTheme);

        // History
        historyToggle.addEventListener('click', toggleHistory);
        clearHistoryBtn.addEventListener('click', clearHistory);
        overlay.addEventListener('click', closeHistory);

        // Auto-translate on language change
        sourceLang.addEventListener('change', () => {
            if (sourceText.value.trim()) autoTranslate();
        });
        targetLang.addEventListener('change', () => {
            if (sourceText.value.trim()) autoTranslate();
        });
    }

    // ===== Translation Logic =====
    async function handleTranslate() {
        const text = sourceText.value.trim();
        if (!text) {
            showToast('Please enter some text to translate', 'error');
            sourceText.focus();
            return;
        }

        const src = sourceLang.value === 'auto' ? 'autodetect' : sourceLang.value;
        const tgt = targetLang.value;

        if (src === tgt && src !== 'autodetect') {
            showToast('Source and target languages are the same', 'error');
            return;
        }

        setLoading(true);

        try {
            const langPair = `${src === 'autodetect' ? 'autodetect' : src}|${tgt}`;
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;

            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP error: ${response.status}`);

            const data = await response.json();

            if (data.responseStatus === 200 || data.responseStatus === 403) {
                const translated = data.responseData.translatedText;

                // Don't show if it's just an error message
                if (translated && !translated.includes('MYMEMORY WARNING') && translated.toUpperCase() !== 'INVALID LANGUAGE PAIR SPECIFIED') {
                    setTargetText(translated);

                    // Show detected language
                    if (sourceLang.value === 'auto' && data.responseData.detectedLanguage) {
                        const detected = data.responseData.detectedLanguage;
                        const langName = LANG_NAMES[detected] || detected;
                        detectedLang.textContent = `Detected: ${langName}`;
                    } else {
                        detectedLang.textContent = '';
                    }

                    // Save to history
                    addToHistory(text, translated, sourceLang.value, targetLang.value);
                } else {
                    throw new Error('Translation not available for this language pair');
                }
            } else {
                throw new Error(data.responseData?.translatedText || 'Translation failed');
            }
        } catch (error) {
            console.error('Translation error:', error);
            showToast(error.message || 'Translation failed. Please try again.', 'error');
        } finally {
            setLoading(false);
        }
    }

    function autoTranslate() {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            handleTranslate();
        }, 600);
    }

    // ===== Input Handling =====
    function handleInput() {
        const text = sourceText.value;
        if (text.length > MAX_CHARS) {
            sourceText.value = text.substring(0, MAX_CHARS);
        }
        updateCharCount();

        // Auto-translate with debounce
        if (text.trim().length > 2) {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                handleTranslate();
            }, 1000);
        }

        if (!text.trim()) {
            setTargetText('');
            detectedLang.textContent = '';
        }
    }

    function updateCharCount() {
        const len = sourceText.value.length;
        charCount.textContent = `${len.toLocaleString()} / ${MAX_CHARS.toLocaleString()}`;

        if (len > MAX_CHARS * 0.9) {
            charCount.style.color = '#ef4444';
        } else {
            charCount.style.color = '';
        }
    }

    function handleClear() {
        sourceText.value = '';
        setTargetText('');
        detectedLang.textContent = '';
        updateCharCount();
        sourceText.focus();
    }

    // ===== Swap Languages =====
    function handleSwap() {
        if (sourceLang.value === 'auto') {
            showToast('Cannot swap when source is set to Auto Detect', 'error');
            return;
        }

        const tempLang = sourceLang.value;
        sourceLang.value = targetLang.value;
        targetLang.value = tempLang;

        const tempText = sourceText.value;
        const translatedText = getTargetTextContent();

        if (translatedText && translatedText !== 'Translation will appear here...') {
            sourceText.value = translatedText;
            setTargetText(tempText);
            updateCharCount();
        }
    }

    // ===== Target Text Helpers =====
    function setTargetText(text) {
        if (text) {
            targetText.innerHTML = '';
            targetText.textContent = text;
        } else {
            targetText.innerHTML = '<span class="placeholder-text">Translation will appear here...</span>';
        }
    }

    function getTargetTextContent() {
        const placeholder = targetText.querySelector('.placeholder-text');
        if (placeholder) return '';
        return targetText.textContent;
    }

    // ===== Loading State =====
    function setLoading(loading) {
        if (loading) {
            translateBtn.classList.add('loading');
            translateBtn.disabled = true;
        } else {
            translateBtn.classList.remove('loading');
            translateBtn.disabled = false;
        }
    }

    // ===== Text-to-Speech =====
    function speak(text, lang) {
        if (!text) {
            showToast('No text to speak', 'error');
            return;
        }

        if (!('speechSynthesis' in window)) {
            showToast('Speech not supported in this browser', 'error');
            return;
        }

        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);

        // Map language codes
        const langMap = {
            'auto': 'en-US', 'en': 'en-US', 'es': 'es-ES', 'fr': 'fr-FR',
            'de': 'de-DE', 'it': 'it-IT', 'pt': 'pt-PT', 'ru': 'ru-RU',
            'ja': 'ja-JP', 'ko': 'ko-KR', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW',
            'ar': 'ar-SA', 'hi': 'hi-IN', 'tr': 'tr-TR', 'nl': 'nl-NL',
            'pl': 'pl-PL', 'sv': 'sv-SE', 'fi': 'fi-FI', 'da': 'da-DK',
            'no': 'no-NO', 'uk': 'uk-UA', 'el': 'el-GR', 'cs': 'cs-CZ',
            'th': 'th-TH', 'vi': 'vi-VN'
        };

        utterance.lang = langMap[lang] || lang;
        utterance.rate = 0.9;
        utterance.pitch = 1;
        window.speechSynthesis.speak(utterance);
        showToast('🔊 Speaking...', 'success');
    }

    // ===== Clipboard =====
    async function copyToClipboard(text, message) {
        if (!text) {
            showToast('Nothing to copy', 'error');
            return;
        }

        try {
            await navigator.clipboard.writeText(text);
            showToast(message || 'Copied!', 'success');
        } catch {
            // Fallback
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            showToast(message || 'Copied!', 'success');
        }
    }

    // ===== Theme =====
    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('linguaflow-theme', next);
        updateThemeIcon(next);
    }

    function loadTheme() {
        const saved = localStorage.getItem('linguaflow-theme') || 'dark';
        document.documentElement.setAttribute('data-theme', saved);
        updateThemeIcon(saved);
    }

    function updateThemeIcon(theme) {
        const sun = themeToggle.querySelector('.icon-sun');
        const moon = themeToggle.querySelector('.icon-moon');
        if (theme === 'light') {
            sun.style.display = 'none';
            moon.style.display = 'block';
        } else {
            sun.style.display = 'block';
            moon.style.display = 'none';
        }
    }

    // ===== History =====
    function toggleHistory() {
        historyPanel.classList.toggle('open');
        overlay.classList.toggle('show');
    }

    function closeHistory() {
        historyPanel.classList.remove('open');
        overlay.classList.remove('show');
    }

    function createOverlay() {
        overlay = document.createElement('div');
        overlay.className = 'history-overlay';
        document.body.appendChild(overlay);
    }

    function addToHistory(source, translated, srcLang, tgtLang) {
        const item = {
            id: Date.now(),
            source: source.substring(0, 200),
            translated: translated.substring(0, 200),
            srcLang,
            tgtLang,
            timestamp: new Date().toISOString()
        };

        history.unshift(item);
        if (history.length > 50) history.pop();

        saveHistory();
        renderHistory();
    }

    function renderHistory() {
        // Update badge
        if (history.length > 0) {
            historyBadge.style.display = 'flex';
            historyBadge.textContent = history.length;
            historyEmpty.style.display = 'none';
        } else {
            historyBadge.style.display = 'none';
            historyEmpty.style.display = 'flex';
        }

        // Remove existing items
        const existing = historyList.querySelectorAll('.history-item');
        existing.forEach(el => el.remove());

        // Render items
        history.forEach((item) => {
            const el = document.createElement('div');
            el.className = 'history-item';
            el.innerHTML = `
                <div class="history-item-langs">
                    <span>${LANG_NAMES[item.srcLang] || item.srcLang}</span>
                    <span class="arrow">→</span>
                    <span>${LANG_NAMES[item.tgtLang] || item.tgtLang}</span>
                </div>
                <div class="history-item-source">${escapeHtml(item.source)}</div>
                <div class="history-item-target">${escapeHtml(item.translated)}</div>
                <div class="history-item-time">${formatTime(item.timestamp)}</div>
            `;

            el.addEventListener('click', () => {
                sourceText.value = item.source;
                setTargetText(item.translated);
                sourceLang.value = item.srcLang;
                targetLang.value = item.tgtLang;
                updateCharCount();
                closeHistory();
            });

            historyList.appendChild(el);
        });
    }

    function clearHistory() {
        history = [];
        saveHistory();
        renderHistory();
        showToast('History cleared', 'success');
    }

    function saveHistory() {
        try {
            localStorage.setItem('linguaflow-history', JSON.stringify(history));
        } catch (e) {
            console.warn('Could not save history:', e);
        }
    }

    function loadHistory() {
        try {
            const saved = localStorage.getItem('linguaflow-history');
            if (saved) {
                history = JSON.parse(saved);
            }
        } catch (e) {
            history = [];
        }
        renderHistory();
    }

    // ===== Toast Notification =====
    let toastTimeout = null;

    function showToast(message, type = '') {
        clearTimeout(toastTimeout);
        toast.textContent = message;
        toast.className = 'toast';
        if (type) toast.classList.add(type);

        requestAnimationFrame(() => {
            toast.classList.add('show');
        });

        toastTimeout = setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    }

    // ===== Utilities =====
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function formatTime(isoString) {
        const date = new Date(isoString);
        const now = new Date();
        const diff = now - date;

        if (diff < 60000) return 'Just now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;

        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // ===== Start =====
    init();
})();
