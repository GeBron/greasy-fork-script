// ==UserScript==
// @name         X (Twitter) 官方小鸟图标修复
// @namespace    http://tampermonkey.net/
// @version      1.5
// @description  修复 X (Twitter) 用户名中的小鸟和 Apple Logo 在自定义字体替换后显示异常的问题
// @author       GeBron
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        none
// @run-at       document-start
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/x-bird-logo.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/x-bird-logo.js
// ==/UserScript==

(function () {
    'use strict';

    const FONT_URL = 'https://abs.twimg.com/fonts/chirp-regular-web.woff2';

    const BIRD_CHAR = '\uEA00';
    const APPLE_CHAR = '\uF8FF';

    const GLYPH_CLASS = 'x-logo-font-fix-glyph';
    const BIRD_CLASS = 'x-logo-font-fix-bird';
    const APPLE_CLASS = 'x-logo-font-fix-apple';
    const STYLE_ID = 'x-logo-font-fix-style';

    /**
     * Register the original Chirp font for the Twitter Bird glyph.
     * The Apple Logo uses X's own TwitterChirp font.
     */
    function installStyle() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement('style');
        style.id = STYLE_ID;

        style.textContent = `
            @font-face {
                font-family: 'ChirpBirdGlyph';
                src: url('${FONT_URL}') format('woff2');
                font-weight: 400;
                font-style: normal;
                font-display: swap;
                unicode-range: U+EA00;
            }

            .${BIRD_CLASS} {
                font-family: 'ChirpBirdGlyph', 'TwitterChirp', sans-serif !important;
            }

            .${APPLE_CLASS} {
                font-family: 'TwitterChirp', sans-serif !important;
            }

            .${GLYPH_CLASS} {
                display: inline;
                font-weight: inherit;
                font-style: inherit;
                line-height: inherit;
            }
        `;

        (document.head || document.documentElement).appendChild(style);

        // Preload the Bird glyph font.
        if (document.fonts) {
            document.fonts
                .load(`400 16px "ChirpBirdGlyph"`, BIRD_CHAR)
                .catch(() => {});
        }
    }

    /**
     * Replace only the logo characters with dedicated spans.
     * Ordinary text keeps its original inherited font.
     */
    function fixTextNode(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE) return;

        const text = node.nodeValue;
        if (!text || (!text.includes(BIRD_CHAR) && !text.includes(APPLE_CHAR))) {
            return;
        }

        const parent = node.parentElement;
        if (!parent) return;

        // Avoid modifying editable content, SVG text, and existing logo wrappers.
        if (
            parent.closest(`.${GLYPH_CLASS}`) ||
            parent.closest('script, style, textarea, input, svg') ||
            parent.isContentEditable
        ) {
            return;
        }

        const fragment = document.createDocumentFragment();
        const regex = /[\uEA00\uF8FF]/g;

        let lastIndex = 0;
        let match;

        while ((match = regex.exec(text)) !== null) {
            if (match.index > lastIndex) {
                fragment.appendChild(
                    document.createTextNode(text.slice(lastIndex, match.index))
                );
            }

            const span = document.createElement('span');
            const isBird = match[0] === BIRD_CHAR;

            span.className = `${GLYPH_CLASS} ${
                isBird ? BIRD_CLASS : APPLE_CLASS
            }`;

            span.textContent = match[0];
            fragment.appendChild(span);

            lastIndex = regex.lastIndex;
        }

        if (lastIndex < text.length) {
            fragment.appendChild(
                document.createTextNode(text.slice(lastIndex))
            );
        }

        node.parentNode.replaceChild(fragment, node);
    }

    /**
     * Scan text nodes inside an added DOM subtree.
     */
    function scanSubtree(root) {
        if (!root) return;

        if (root.nodeType === Node.TEXT_NODE) {
            fixTextNode(root);
            return;
        }

        if (root.nodeType !== Node.ELEMENT_NODE &&
            root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
            return;
        }

        if (
            root.nodeType === Node.ELEMENT_NODE &&
            root.classList.contains(GLYPH_CLASS)
        ) {
            return;
        }

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT
        );

        const targets = [];
        let node;

        while ((node = walker.nextNode())) {
            const text = node.nodeValue;
            if (text && (text.includes(BIRD_CHAR) || text.includes(APPLE_CHAR))) {
                targets.push(node);
            }
        }

        // Replace after traversal so TreeWalker is never invalidated by detached nodes.
        targets.forEach(fixTextNode);
    }

    /**
     * Observe dynamic content updates made by React.
     */
    function startObserver() {
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'characterData') {
                    fixTextNode(mutation.target);
                    continue;
                }

                if (mutation.type === 'childList') {
                    mutation.addedNodes.forEach(scanSubtree);
                }
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    /**
     * Initialize after the document body becomes available.
     */
    function start() {
        if (!document.documentElement || !document.body) {
            return false;
        }

        installStyle();
        scanSubtree(document.body);
        startObserver();

        return true;
    }

    if (!start()) {
        const bootObserver = new MutationObserver(() => {
            if (start()) {
                bootObserver.disconnect();
            }
        });

        bootObserver.observe(document, {
            childList: true,
            subtree: true
        });
    }
})();
