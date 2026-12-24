// ==UserScript==
// @name         4D4Y 论坛帖子新标签页打开
// @namespace    http://tampermonkey.net/
// @version      1.4
// @description  强制 4D4Y 论坛帖子列表中的标题链接在点击时于新标签页打开
// @author       GeBron
// @match        *://www.4d4y.com/forum/forumdisplay.php*
// @grant        none
// @run-at       document-idle
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/4d4y-open-in-new-tab.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/4d4y-open-in-new-tab.js
// ==/UserScript==

(function () {
    'use strict';

    function ensureSafeBlank(link) {
        if (link.getAttribute('target') !== '_blank') {
            link.setAttribute('target', '_blank');
        }
        const relTokens = new Set(
            (link.getAttribute('rel') || '').split(/\s+/).filter(Boolean)
        );
        let changed = false;
        ['noopener', 'noreferrer'].forEach(token => {
            if (!relTokens.has(token)) {
                relTokens.add(token);
                changed = true;
            }
        });
        if (changed) {
            link.setAttribute('rel', Array.from(relTokens).join(' '));
        }
    }

    function applyTargetBlank() {
        // 不依赖标题外层是否包了 <span>，同时排除标题旁的页码链接
        const links = document.querySelectorAll('th.subject a[href*="viewthread.php"]:not(.threadpages a)');
        links.forEach(ensureSafeBlank);
    }

    function debounce(fn, wait) {
        let timer = null;
        return function (...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), wait);
        };
    }

    function init() {
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', init, { once: true });
            return;
        }
        applyTargetBlank();
        const observer = new MutationObserver(debounce(applyTargetBlank, 200));
        observer.observe(document.body, { childList: true, subtree: true });
    }

    init();
})();
