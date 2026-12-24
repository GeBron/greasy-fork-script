// ==UserScript==
// @name         X (Twitter) 动态绝对时间格式化
// @namespace    http://tampermonkey.net/
// @version      1.6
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

    // 复用现有文本节点，避免替换整个 DOM
    function setDisplayText(target, text) {
        if (!target || target.textContent === text) return;

        const textNode = target.firstChild;

        if (textNode && textNode.nodeType === Node.TEXT_NODE) {
            textNode.nodeValue = text;
            return;
        }

        // 兼容仅包裹单个 <span> 文本节点的场景，不破坏多子节点结构
        if (target.childNodes.length === 1 && target.firstElementChild?.tagName === 'SPAN') {
            const span = target.firstElementChild;
            if (span.childNodes.length === 1 && span.firstChild?.nodeType === Node.TEXT_NODE) {
                span.firstChild.nodeValue = text;
            }
        }
    }

    // 从 Twitter Snowflake ID 获取推文发布时间
    function getDateFromStatusId(id) {
        try {
            if (!/^\d+$/.test(id)) return null;

            const timestamp = (BigInt(id) >> 22n) + TWITTER_EPOCH;
            const date = new Date(Number(timestamp));

            if (isNaN(date.getTime())) return null;

            return date;
        } catch {
            return null;
        }
    }

    const DETAIL_TIME_PATTERNS = [
        // 中文界面：10:33 · 2026年12月24日
        /^\d{1,2}:\d{2}\s*[·•]\s*\d{4}年\d{1,2}月\d{1,2}日$/,
        // 英文界面：10:33 AM · Dec 24, 2026
        /^\d{1,2}:\d{2}(?:\s*[AP]M)?\s*[·•]\s*[A-Za-z]{3,9}\s+\d{1,2},\s*\d{4}$/i,
        // 英文界面变体：10:33 · 24 Dec 2026
        /^\d{1,2}:\d{2}(?:\s*[AP]M)?\s*[·•]\s*\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/i
    ];

    // 判断是否为新版 X 的时间链接，并返回推文 ID
    function getTimestampStatusId(link) {
        if (!link || link.tagName !== 'A') return null;

        const href = link.getAttribute('href') || '';
        const match = href.match(/\/status\/(\d+)/);
        if (!match) return null;

        // 首页和用户主页：ID 以 -time 结尾
        if (link.id.endsWith('-time')) return match[1];

        // 详情页：时间 + 日期
        const text = link.textContent.trim();
        return DETAIL_TIME_PATTERNS.some(re => re.test(text)) ? match[1] : null;
    }

    // 格式化新版 X 时间链接
    function formatTimestampLink(link) {
        const statusId = getTimestampStatusId(link);
        if (!statusId) return;

        const date = getDateFromStatusId(statusId);
        if (!date) return;

        const displayTime = computeDisplayTime(date);

        // 只修改现有文本节点，绝不替换链接内部 HTML
        setDisplayText(link, displayTime);
    }

    // 格式化旧版 time 元素（兼容旧版 X）
    function formatTimeElement(timeEl) {
        if (!timeEl || timeEl.tagName !== 'TIME') return;

        const datetime = timeEl.getAttribute('datetime');
        if (!datetime) return;

        const date = new Date(datetime);
        if (isNaN(date.getTime())) return;

        const target = timeEl.querySelector('span') || timeEl;

        setDisplayText(target, computeDisplayTime(date));
    }

    // 格式化指定 DOM 范围
    function formatAllWithin(root) {
        if (!root || (root.nodeType !== 1 && root.nodeType !== 9)) return;

        if (root.nodeType === 1) {
            if (root.tagName === 'TIME') {
                formatTimeElement(root);
            }

            if (root.tagName === 'A') {
                formatTimestampLink(root);
            }
        }

        if (!root.querySelectorAll) return;

        root.querySelectorAll('time[datetime]').forEach(formatTimeElement);

        root.querySelectorAll('a[href*="/status/"]').forEach(formatTimestampLink);
    }

    // 获取节点所属的时间链接
    function closestTimestampLink(node) {
        const el = node.nodeType === Node.TEXT_NODE
            ? node.parentElement
            : node;

        return el?.closest?.('a[href*="/status/"]') || null;
    }

    // 监听 X 动态 DOM 更新
    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                mutation.addedNodes.forEach(formatAllWithin);

                const link = closestTimestampLink(mutation.target);
                if (link) formatTimestampLink(link);

            } else if (mutation.type === 'characterData') {
                const link = closestTimestampLink(mutation.target);

                if (link) {
                    formatTimestampLink(link);
                } else {
                    const timeEl = mutation.target.parentElement?.closest('time');
                    if (timeEl) formatTimeElement(timeEl);
                }
            } else if (mutation.type === 'attributes') {
                const link = closestTimestampLink(mutation.target);
                if (link) formatTimestampLink(link);

                if (mutation.target.tagName === 'TIME') {
                    formatTimeElement(mutation.target);
                }
            }
        }
    });

    function initialize() {
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', initialize, { once: true });
            return;
        }

        formatAllWithin(document.body);

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['datetime', 'href', 'id']
        });
    }

    initialize();

})();
