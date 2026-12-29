// ==UserScript==
// @name         Windows 国旗 Emoji 修复器
// @name:en      Windows Country Flag Emoji Fixer
// @namespace    https://greasyfork.org/
// @version      2.0.0
// @description  修复 Windows Chrome、Edge 中标准国家旗帜 Emoji 显示为字母的问题。
// @author       YourName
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
    const FLAG_REGEX = /[\u{1F1E6}-\u{1F1FF}]{2}/gu;

    const SKIP_SELECTOR = [
        'script',
        'style',
        'noscript',
        'textarea',
        'input',
        'select',
        'option',
        'code',
        'pre',
        '[contenteditable="true"]',
        '[contenteditable=""]',
        `.${CLASS_NAME}`
    ].join(',');

    let fontReady = false;
    let observer = null;

    // =========================================================
    // 下载字体并使用 Blob 加载
    // =========================================================

    function loadFont() {
        GM_xmlhttpRequest({
            method: 'GET',
            url: FONT_URL,
            responseType: 'arraybuffer',
            timeout: 30000,

            onload(response) {
                if (response.status < 200 || response.status >= 300 ||
                    !response.response) {
                    console.error(
                        '[国旗修复器] 字体下载失败，HTTP:',
                        response.status
                    );
                    return;
                }

                try {
                    const blob = new Blob(
                        [response.response],
                        { type: 'font/woff2' }
                    );

                    const fontUrl = URL.createObjectURL(blob);

                    GM_addStyle(`
                        @font-face {
                            font-family: "${FONT_NAME}";
                            src: url("${fontUrl}") format("woff2");
                            unicode-range: U+1F1E6-1F1FF;
                            font-display: block;
                        }

                        .${CLASS_NAME} {
                            font-family: "${FONT_NAME}" !important;
                            font-variant-emoji: emoji;
                            white-space: nowrap;
                            display: inline;
                        }
                    `);

                    // 等待浏览器真正加载字体。
                    document.fonts.load(
                        `16px "${FONT_NAME}"`,
                        '🇺🇸'
                    ).then((loadedFonts) => {
                        if (!loadedFonts.length) {
                            console.error(
                                '[国旗修复器] 字体没有成功加载'
                            );
                            return;
                        }

                        fontReady = true;
                        log('字体加载成功');

                        startObserver();
                    }).catch((error) => {
                        console.error(
                            '[国旗修复器] 字体加载异常:',
                            error
                        );
                    });

                } catch (error) {
                    console.error(
                        '[国旗修复器] 字体初始化失败:',
                        error
                    );
                }
            },

            onerror(error) {
                console.error('[国旗修复器] 字体请求失败:', error);
            },

            ontimeout() {
                console.error('[国旗修复器] 字体请求超时');
            }
        });
    }

    // =========================================================
    // 判断文本节点是否需要跳过
    // =========================================================

    function shouldSkip(node) {
        const parent = node.parentElement;

        if (!parent) return true;

        return Boolean(parent.closest(SKIP_SELECTOR));
    }

    // =========================================================
    // 修复单个文本节点
    // =========================================================

    function fixTextNode(node) {
        if (!fontReady || !node || node.nodeType !== Node.TEXT_NODE) {
            return;
        }

        if (shouldSkip(node)) return;

        const text = node.nodeValue;

        if (!text || !text.includes('\u{1F1E6}')) {
            // 这里只是快速过滤；其他首字母的旗帜由正则处理。
            if (!text || !/[\u{1F1E6}-\u{1F1FF}]/u.test(text)) {
                return;
            }
        }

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

    // =========================================================
    // 扫描 DOM
    // =========================================================

    function scan(root) {
        if (!fontReady || !root) return;

        if (root.nodeType === Node.TEXT_NODE) {
            fixTextNode(root);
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
            root.matches(SKIP_SELECTOR)
        ) {
            return;
        }

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node) {
                    if (!node.nodeValue ||
                        !/[\u{1F1E6}-\u{1F1FF}]/u.test(node.nodeValue)) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    if (shouldSkip(node)) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        const nodes = [];
        let node;

        while ((node = walker.nextNode())) {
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
        if (!document.documentElement || observer) return;

        // 先扫描已有内容。
        scan(document.documentElement);

        observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'characterData') {
                    fixTextNode(mutation.target);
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

    loadFont();

})();
