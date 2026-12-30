// ==UserScript==
// @name         Windows 国旗 Emoji 修复器
// @name:en      Windows Country Flag Emoji Fixer
// @namespace    https://greasyfork.org/
// @version      3.1
// @description  修复 Windows Chrome、Edge 中标准国家旗帜 Emoji 显示为字母的问题。
// @description:en Fix standard country flag emoji rendering on Windows Chromium browsers.
// @author       GeBron
// @license      MIT
// @match        *://*/*
// @run-at       document-start
// @updateURL    https://update.greasyfork.org/scripts/613574/Windows%20%E5%9B%BD%E6%97%97%20Emoji%20%E4%BF%AE%E5%A4%8D%E5%99%A8.user.js
// @downloadURL  https://update.greasyfork.org/scripts/613574/Windows%20%E5%9B%BD%E6%97%97%20Emoji%20%E4%BF%AE%E5%A4%8D%E5%99%A8.user.js
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @connect      cdn.jsdelivr.net
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    // =========================================================
    // 配置
    // =========================================================

    const FONT_URL =
        'https://cdn.jsdelivr.net/npm/country-flag-emoji-polyfill@0.1/dist/TwemojiCountryFlags.woff2';

    const FONT_NAME = 'WindowsCountryFlagFixer';

    const CLASS_NAME = 'wcf-flag-emoji';

    const DEBUG = false;

    const log = (...args) => {
        if (DEBUG) console.log('[国旗修复器]', ...args);
    };

    // 仅处理 Windows。
    if (!/Windows/i.test(navigator.userAgent)) {
        return;
    }

    // 标准国旗：两个区域指示符字符。
    const FLAG_TEST_REGEX = /[\u{1F1E6}-\u{1F1FF}]{2}/u;
    const FLAG_REGEX = /[\u{1F1E6}-\u{1F1FF}]{2}/gu;

    const SKIP_SELECTOR = [
        'head',
        'title',
        'script',
        'style',
        'noscript',
        'template',
        'textarea',
        'input',
        'select',
        'option',
        'optgroup',
        'code',
        'pre',
        'svg',
        'math',
        'canvas',
        'iframe',
        '[contenteditable="true" i]',
        '[contenteditable="plaintext-only" i]',
        '[contenteditable=""]',
        `.${CLASS_NAME}`
    ].join(',');

    // 'idle' | 'loading' | 'ready' | 'failed'
    let fontState = 'idle';
    let observer = null;

    // =========================================================
    // 注入样式与加载字体（优先 FontFace，失败回退 Blob）
    // =========================================================

    function injectClassStyle() {
        GM_addStyle(`
            .${CLASS_NAME} {
                font-family: "${FONT_NAME}", "Twemoji Mozilla", "Apple Color Emoji", "Segoe UI Emoji", sans-serif !important;
                font-variant-emoji: emoji;
                white-space: nowrap;
                display: inline;
            }
        `);
    }

    function markFontReady() {
        fontState = 'ready';
        log('字体加载成功');

        if (document.documentElement) {
            scan(document.documentElement);
        }
    }

    function markFontFailed(message, detail) {
        fontState = 'failed';
        if (observer) {
            observer.disconnect();
        }
        if (detail !== undefined) {
            console.error(`[国旗修复器] ${message}`, detail);
        } else {
            console.error(`[国旗修复器] ${message}`);
        }
    }

    async function initFontFromBuffer(buffer) {
        // 优先使用 FontFace + ArrayBuffer，避免部分站点严格 CSP 拦截 blob: 字体。
        if (typeof FontFace === 'function' && document.fonts) {
            try {
                const font = new FontFace(FONT_NAME, buffer, {
                    unicodeRange: 'U+1F1E6-1F1FF',
                    display: 'block'
                });
                await font.load();
                document.fonts.add(font);
                injectClassStyle();
                markFontReady();
                return;
            } catch (error) {
                log('FontFace 加载失败，回退至 Blob 方案:', error);
            }
        }

        const blob = new Blob([buffer], { type: 'font/woff2' });
        const fontUrl = URL.createObjectURL(blob);

        GM_addStyle(`
            @font-face {
                font-family: "${FONT_NAME}";
                src: url("${fontUrl}") format("woff2");
                unicode-range: U+1F1E6-1F1FF;
                font-display: block;
            }
        `);
        injectClassStyle();

        if (!document.fonts) {
            markFontReady();
            return;
        }

        try {
            const loadedFonts = await document.fonts.load(
                `16px "${FONT_NAME}"`,
                '🇺🇸'
            );

            if (!loadedFonts.length) {
                markFontFailed('字体没有成功加载');
                return;
            }

            markFontReady();
        } finally {
            URL.revokeObjectURL(fontUrl);
        }
    }

    function loadFont() {
        if (fontState !== 'idle') return;
        fontState = 'loading';

        GM_xmlhttpRequest({
            method: 'GET',
            url: FONT_URL,
            responseType: 'arraybuffer',
            timeout: 30000,

            onload(response) {
                if (response.status < 200 || response.status >= 300 ||
                    !response.response) {
                    markFontFailed('字体下载失败，HTTP:', response.status);
                    return;
                }

                initFontFromBuffer(response.response).catch((error) => {
                    markFontFailed('字体初始化失败:', error);
                });
            },

            onerror(error) {
                markFontFailed('字体请求失败:', error);
            },

            ontimeout() {
                markFontFailed('字体请求超时');
            }
        });
    }

    // =========================================================
    // 判断节点是否需要跳过
    // =========================================================

    function shouldSkipElement(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        return el.isContentEditable || Boolean(el.closest(SKIP_SELECTOR));
    }

    function shouldSkip(node) {
        const parent = node.parentElement;
        if (!parent) return true;
        return shouldSkipElement(parent);
    }

    // =========================================================
    // 修复单个文本节点
    // =========================================================

    function fixTextNode(node) {
        if (fontState !== 'ready' || !node || node.nodeType !== Node.TEXT_NODE) {
            return;
        }

        if (shouldSkip(node)) return;

        const text = node.nodeValue;
        if (!text || !FLAG_TEST_REGEX.test(text)) return;

        FLAG_REGEX.lastIndex = 0;

        const fragment = document.createDocumentFragment();

        let lastIndex = 0;
        let match;
        let found = false;

        while ((match = FLAG_REGEX.exec(text)) !== null) {
            const start = match.index;
            const end = start + match[0].length;

            if (start > lastIndex) {
                fragment.appendChild(
                    document.createTextNode(
                        text.slice(lastIndex, start)
                    )
                );
            }

            const span = document.createElement('span');
            span.className = CLASS_NAME;
            span.textContent = match[0];

            fragment.appendChild(span);

            lastIndex = end;
            found = true;
        }

        if (!found) return;

        if (lastIndex < text.length) {
            fragment.appendChild(
                document.createTextNode(text.slice(lastIndex))
            );
        }

        node.parentNode.replaceChild(fragment, node);

        log('已处理:', text);
    }

    function handleTextNode(node) {
        if (fontState === 'failed' || fontState === 'loading') return;
        if (!node || node.nodeType !== Node.TEXT_NODE) return;
        if (shouldSkip(node)) return;

        const text = node.nodeValue;
        if (!text || !FLAG_TEST_REGEX.test(text)) return;

        if (fontState === 'idle') {
            loadFont();
            return;
        }

        fixTextNode(node);
    }

    // =========================================================
    // 扫描 DOM（检测到国旗后才按需下载字体）
    // =========================================================

    function scan(root) {
        if (fontState === 'failed' || fontState === 'loading' || !root) return;

        if (root.nodeType === Node.TEXT_NODE) {
            handleTextNode(root);
            return;
        }

        if (
            root.nodeType !== Node.ELEMENT_NODE &&
            root.nodeType !== Node.DOCUMENT_NODE &&
            root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE
        ) {
            return;
        }

        if (
            root.nodeType === Node.ELEMENT_NODE &&
            shouldSkipElement(root)
        ) {
            return;
        }

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
            {
                acceptNode(node) {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        if (node.isContentEditable || node.matches(SKIP_SELECTOR)) {
                            return NodeFilter.FILTER_REJECT;
                        }
                        return NodeFilter.FILTER_SKIP;
                    }

                    if (!node.nodeValue || !FLAG_TEST_REGEX.test(node.nodeValue)) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        const nodes = [];
        let node;

        while ((node = walker.nextNode())) {
            if (fontState === 'idle') {
                // 首次检测到国旗 Emoji，立即触发按需下载，加载完成后会全量重扫。
                loadFont();
                return;
            }
            nodes.push(node);
        }

        for (const textNode of nodes) {
            fixTextNode(textNode);
        }
    }

    // =========================================================
    // 监听动态页面
    // =========================================================

    function startObserver() {
        if (observer) return;

        if (!document.documentElement) {
            document.addEventListener('DOMContentLoaded', startObserver, { once: true });
            return;
        }

        // 先扫描已有内容（若存在国旗 Emoji 则按需触发字体下载）。
        scan(document.documentElement);

        observer = new MutationObserver((mutations) => {
            if (fontState === 'failed' || fontState === 'loading') {
                return;
            }

            for (const mutation of mutations) {
                if (mutation.type === 'characterData') {
                    handleTextNode(mutation.target);
                    continue;
                }

                for (const node of mutation.addedNodes) {
                    scan(node);
                }
            }
        });

        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
            characterData: true
        });

        log('动态内容监听已启动');
    }

    // =========================================================
    // 启动
    // =========================================================

    startObserver();

})();
