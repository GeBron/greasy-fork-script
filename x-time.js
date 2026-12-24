
// ==UserScript==
// @name         X (Twitter) 动态绝对时间格式化
// @namespace    http://tampermonkey.net/
// @version      1.4
// @description  将 X (Twitter) 相对时间转换为精确绝对时间，兼容新版 X 网页
// @author       GeBron
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        none
// @run-at       document-idle
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/x-time.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/x-time.js
// ==/UserScript==

(function () {
    'use strict';

    const TWITTER_EPOCH = 1288834974657n;

    // 格式化绝对时间
    function computeDisplayTime(date, now = new Date()) {
        const isToday = date.toDateString() === now.toDateString();
        const isThisYear = date.getFullYear() === now.getFullYear();

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');

        if (isToday) {
            return `${hours}:${minutes}`;
        } else if (isThisYear) {
            return `${month}-${day} ${hours}:${minutes}`;
        } else {
            return `${year}-${month}-${day} ${hours}:${minutes}`;
        }
    }

    // 修改文本，尽量复用原有文本节点
    function setDisplayText(target, text) {
        if (!target || target.textContent === text) return;

        const textNode = target.firstChild;

        if (textNode && textNode.nodeType === Node.TEXT_NODE) {
            textNode.nodeValue = text;
        } else {
            target.textContent = text;
        }
    }

    // 格式化时间元素
    function formatTimeElement(timeEl) {
        if (!timeEl || timeEl.tagName !== 'TIME') return false;

        const datetime = timeEl.getAttribute('datetime');
        if (!datetime) return false;

        const date = new Date(datetime);
        if (isNaN(date.getTime())) return false;

        const target = timeEl.querySelector('span') || timeEl;
        setDisplayText(target, computeDisplayTime(date));

        return true;
    }

    // 从 Twitter Snowflake ID 还原推文创建时间
    function getDateFromStatusId(id) {
        try {
            const timestamp = (BigInt(id) >> 22n) + TWITTER_EPOCH;
            const date = new Date(Number(timestamp));

            if (isNaN(date.getTime())) return null;

            return date;
        } catch {
            return null;
        }
    }

    // 新版 X 备用方案：从推文链接获取时间
    function formatFromStatusId(article) {
        const links = article.querySelectorAll('a[href*="/status/"]');

        for (const link of links) {
            // 排除引用推文及嵌套推文的链接
            if (link.closest('article') !== article) continue;

            const match = link.href.match(/\/status\/(\d+)/);
            if (!match) continue;

            const date = getDateFromStatusId(match[1]);
            if (!date) continue;

            const target = link.querySelector('span') || link;

            setDisplayText(target, computeDisplayTime(date));

            return true;
        }

        return false;
    }

    // 格式化单条推文
    function formatArticle(article) {
        if (!article || article.tagName !== 'ARTICLE') return;

        // 优先使用原生 datetime 属性
        const timeElements = article.querySelectorAll('time[datetime]');

        for (const timeEl of timeElements) {
            if (timeEl.closest('article') !== article) continue;

            if (formatTimeElement(timeEl)) return;
        }

        // 新版 X 不提供 datetime 时，使用推文 ID
        formatFromStatusId(article);
    }

    // 格式化指定 DOM 范围
    function formatAllWithin(root) {
        if (!root || (root.nodeType !== 1 && root.nodeType !== 9)) return;

        if (root.nodeType === 1) {
            if (root.tagName === 'TIME') {
                formatTimeElement(root);
            }

            if (root.tagName === 'ARTICLE') {
                formatArticle(root);
            }
        }

        if (!root.querySelectorAll) return;

        root.querySelectorAll('time[datetime]').forEach(timeEl => {
            if (!timeEl.closest('article')) {
                formatTimeElement(timeEl);
            }
        });

        root.querySelectorAll('article').forEach(formatArticle);
    }

    // 获取节点所属的推文
    function closestArticle(node) {
        const el = node.nodeType === Node.TEXT_NODE
            ? node.parentElement
            : node;

        return el?.closest?.('article') || null;
    }

    // 监听 X 动态 DOM 更新
    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                mutation.addedNodes.forEach(formatAllWithin);

                // 节点被替换时重新检查所属推文
                if (mutation.target.nodeType === 1) {
                    const article = closestArticle(mutation.target);
                    if (article) formatArticle(article);
                }
            } else if (mutation.type === 'characterData') {
                const article = closestArticle(mutation.target);

                if (article) {
                    formatArticle(article);
                } else {
                    const timeEl = mutation.target.parentElement?.closest('time');
                    if (timeEl) formatTimeElement(timeEl);
                }
            } else if (mutation.type === 'attributes') {
                const article = closestArticle(mutation.target);

                if (article) {
                    formatArticle(article);
                } else if (mutation.target.tagName === 'TIME') {
                    formatTimeElement(mutation.target);
                }
            }
        }
    });

    function initialize() {
        if (!document.body) return;

        formatAllWithin(document.body);

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['datetime', 'href']
        });
    }

    initialize();

})();
