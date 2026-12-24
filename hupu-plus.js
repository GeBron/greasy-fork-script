// ==UserScript==
// @name         虎扑体验增强 (Hupu Plus)
// @namespace    http://tampermonkey.net/
// @version      1.4
// @description  虎扑手机版 (m.hupu.com) 自动跳转 PC 网页版 (bbs.hupu.com)，自动缩小网页版回帖中的超大表情包并支持点击查看原图
// @author       GeBron
// @match        *://m.hupu.com/bbs-share/*
// @match        *://m.hupu.com/bbs/*
// @match        https://bbs.hupu.com/*
// @icon         https://w1.hoopchina.com.cn/images/pc/old/favicon.ico
// @run-at       document-start
// @grant        none
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/hupu-plus.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/hupu-plus.js
// ==/UserScript==

(function () {
    'use strict';

    const host = location.hostname;

    // ========== 模块一：手机版 -> 网页版 自动跳转 ==========
    if (host === 'm.hupu.com') {
        const pattern = /\/(bbs-share|bbs)\/(\d+)(?:-(\d+))?(?:\.html)?/;
        const match = location.pathname.match(pattern);

        if (match && match[2]) {
            const postId = match[2];
            const pageSuffix = match[1] === 'bbs' && match[3] ? `-${match[3]}` : '';
            const newUrl = `https://bbs.hupu.com/${postId}${pageSuffix}.html`;
            location.replace(newUrl);
        }
        return;
    }

    // ========== 模块二：网页版回帖表情包自动缩小 ==========
    if (host === 'bbs.hupu.com') {
        const MAX_SIZE = 150;

        function splitHash(url) {
            const idx = url.indexOf('#');
            return idx === -1
                ? { base: url, hash: '' }
                : { base: url.slice(0, idx), hash: url.slice(idx) };
        }

        // 移除 x-oss-process 查询参数，避免“查看原图”仍打开缩放版本
        function buildOriginalUrl(url) {
            const { base, hash } = splitHash(url);
            const qIdx = base.indexOf('?');
            if (qIdx === -1) return url;

            const path = base.slice(0, qIdx);
            const params = base.slice(qIdx + 1)
                .split('&')
                .filter(p => p && !p.startsWith('x-oss-process='));

            return params.length > 0
                ? `${path}?${params.join('&')}${hash}`
                : `${path}${hash}`;
        }

        // 按 OSS 语法追加或更新 resize,w_300，保留原参数与 hash
        function buildResizedUrl(url) {
            const { base, hash } = splitHash(url);
            if (!base.includes('x-oss-process=')) {
                const connector = base.includes('?') ? '&' : '?';
                return `${base}${connector}x-oss-process=image/resize,w_300${hash}`;
            }

            if (/image\/resize,w_\d+/.test(base)) {
                return `${base.replace(/image\/resize,w_\d+/, 'image/resize,w_300')}${hash}`;
            }

            const updated = base.replace(
                /(x-oss-process=[^&]*)/,
                (match) => {
                    const value = match.slice('x-oss-process='.length);
                    if (value.startsWith('image/')) {
                        return `${match}/resize,w_300`;
                    }
                    return 'x-oss-process=image/resize,w_300';
                }
            );
            return `${updated}${hash}`;
        }

        function resetResizeState(img) {
            if (!img.dataset.originalSrc) return;
            delete img.dataset.originalSrc;
            img.style.maxWidth = '';
            img.style.maxHeight = '';
            img.style.objectFit = '';
            img.style.cursor = '';
            img.removeAttribute('title');
        }

        function resizeReplyImages() {
            const replyImgs = document.querySelectorAll(
                '.post-reply-list img, .reply-list img, .comment-content img'
            );

            replyImgs.forEach(img => {
                const src = img.src;
                // 按 src 记录处理结果：懒加载替换真实图片后会重新处理
                if (!src || img.dataset.resizedSrc === src) return;

                const m = src.match(/_w_(\d+)_h_(\d+)/);

                // 未匹配到尺寸信息时不打标记：可能是懒加载占位图，等真实 src 替换后再处理
                if (!m) return;

                const width = parseInt(m[1], 10);
                const height = parseInt(m[2], 10);

                if (width > MAX_SIZE || height > MAX_SIZE) {
                    img.dataset.originalSrc = buildOriginalUrl(src);
                    img.style.maxWidth = MAX_SIZE + 'px';
                    img.style.maxHeight = MAX_SIZE + 'px';
                    img.style.objectFit = 'contain';
                    img.style.cursor = 'zoom-in';
                    img.title = '点击查看原图';

                    if (!img.dataset.zoomBound) {
                        img.dataset.zoomBound = 'true';
                        img.addEventListener('click', (event) => {
                            if (!img.dataset.originalSrc) return;
                            event.preventDefault();
                            event.stopPropagation();
                            window.open(img.dataset.originalSrc, '_blank', 'noopener');
                        });
                    }

                    img.src = buildResizedUrl(src);
                } else {
                    resetResizeState(img);
                }

                // 记录处理后的 src；之后 src 再变化（懒加载）时会重新进入处理流程
                img.dataset.resizedSrc = img.src;
            });
        }

        function debounce(fn, wait) {
            let timer = null;
            return function (...args) {
                clearTimeout(timer);
                timer = setTimeout(() => fn.apply(this, args), wait);
            };
        }

        function init() {
            resizeReplyImages();

            const observer = new MutationObserver(debounce(resizeReplyImages, 200));

            if (document.body) {
                observer.observe(document.body, {
                    childList: true,
                    subtree: true
                });
            }
        }

        if (document.body) {
            init();
        } else {
            document.addEventListener('DOMContentLoaded', init);
        }
    }
})();
