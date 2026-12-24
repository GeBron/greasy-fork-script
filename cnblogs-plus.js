// ==UserScript==
// @name         博客园体验增强 (Cnblogs Plus)
// @namespace    http://tampermonkey.net/
// @version      1.5
// @description  自动展开博客园折叠的代码块，并使文章标题链接在点击时于新标签页打开
// @author       GeBron
// @match        *://www.cnblogs.com/*
// @grant        none
// @run-at       document-end
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/cnblogs-plus.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/cnblogs-plus.js
// ==/UserScript==

(function () {
    'use strict';

    // ---------------------------------------------------------------
    // 功能一：自动展开折叠状态的代码块
    // ---------------------------------------------------------------
    // 折叠状态下博客园会给代码容器加上 .cnblogs_code_hide（display: none），
    // 展开后由官方脚本移除该 class，因此可据此判断是否处于折叠状态
    function isCollapsed(container) {
        return container.classList.contains('cnblogs_code_hide') ||
            !!container.querySelector('.cnblogs_code_hide');
    }

    function expandCode() {
        document.querySelectorAll('.cnblogs_code').forEach(container => {
            if (!isCollapsed(container)) return;

            // 官方 blog-common.js 把展开事件绑定在 .code_img_closed 上；
            // 部分主题使用 .cnblogs_code_collapse 作为展开按钮
            const trigger =
                container.querySelector('.code_img_closed') ||
                container.querySelector('.cnblogs_code_collapse');

            if (!trigger || trigger.dataset.cnblogsPlusExpanded) return;

            // 先打标记再点击，避免 MutationObserver 在 class 移除前重复触发而来回切换
            trigger.dataset.cnblogsPlusExpanded = 'true';
            trigger.click();
        });
    }

    // ---------------------------------------------------------------
    // 功能二：文章标题新标签页打开
    // 说明：博客园官方首页跳过该逻辑，但代码展开逻辑仍会生效；
    //       详情页的 #cb_post_title_url 指向文章自身，不处理以免重复开标签页
    // ---------------------------------------------------------------
    function isCnblogsHomePage() {
        return /^\/?$/.test(location.pathname);
    }

    const titleSelectors = [
        '.postTitle a',          // 常用模板
        '.postTitle2',           // 常用模板2
        '.entrylistPosttitle a', // 随笔列表模板
        '.post-item-title'       // 新版列表模板
    ];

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
        if (isCnblogsHomePage()) return;
        titleSelectors.forEach(selector => {
            document.querySelectorAll(selector).forEach(link => {
                if (link.tagName === 'A') {
                    ensureSafeBlank(link);
                }
            });
        });
    }

    function runAll() {
        expandCode();
        applyTargetBlank();
    }

    // ---------------------------------------------------------------
    // 防抖逻辑：避免 MutationObserver 高频触发
    // ---------------------------------------------------------------
    function debounce(fn, wait) {
        let timer = null;
        return function (...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), wait);
        };
    }

    const debouncedRunAll = debounce(runAll, 300);

    // ---------------------------------------------------------------
    // 初始化与页面监听
    // ---------------------------------------------------------------
    runAll();

    // 监听 DOM 动态变更（覆盖异步渲染与动态加载内容）
    const observer = new MutationObserver(debouncedRunAll);
    const targetNode = document.body || document.documentElement;
    if (targetNode) {
        observer.observe(targetNode, {
            childList: true,
            subtree: true
        });
    }
})();
