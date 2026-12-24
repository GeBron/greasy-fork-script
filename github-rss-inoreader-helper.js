// ==UserScript==
// @name         GitHub RSS & Inoreader Helper
// @namespace    http://tampermonkey.net/
// @version      1.6
// @description  在 GitHub 仓库侧边栏注入 RSS 订阅区域（Tags/Releases/Issues/Commits），支持一键自动添加到 Inoreader 和快捷复制 Feed 链接
// @author       GeBron
// @match        https://github.com/*
// @match        https://www.inoreader.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_addStyle
// @run-at       document-end
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/github-rss-inoreader-helper.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/github-rss-inoreader-helper.js
// ==/UserScript==

(function () {
    'use strict';

    const PENDING_FEED_KEY = 'pending_inoreader_feed';
    const PENDING_TIME_KEY = 'pending_inoreader_time';

    // =========================================================================
    // 第一部分：在 Inoreader 页面自动接力填入并提交订阅
    // =========================================================================
    if (window.location.hostname === 'www.inoreader.com') {
        const feedUrl = GM_getValue(PENDING_FEED_KEY, '');
        const timestamp = GM_getValue(PENDING_TIME_KEY, 0);

        // 仅处理 60 秒内由 GitHub 按钮触发的订阅任务，避免误触发
        if (!feedUrl && !timestamp) {
            return;
        }
        if (!feedUrl || Date.now() - timestamp > 60 * 1000) {
            GM_deleteValue(PENDING_FEED_KEY);
            GM_deleteValue(PENDING_TIME_KEY);
            return;
        }

        const setNativeValue = (el, value) => {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
            if (setter) {
                setter.call(el, value);
            } else {
                el.value = value;
            }
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        };

        const submitEnter = (el) => {
            ['keydown', 'keypress', 'keyup'].forEach(type => {
                el.dispatchEvent(new KeyboardEvent(type, {
                    key: 'Enter',
                    code: 'Enter',
                    keyCode: 13,
                    which: 13,
                    bubbles: true,
                    cancelable: true
                }));
            });
        };

        const findVisibleInput = (root, selectors) => {
            for (const sel of selectors) {
                const candidates = root.querySelectorAll(sel);
                for (const inp of candidates) {
                    if (inp.offsetParent !== null && !inp.disabled) {
                        return inp;
                    }
                }
            }
            return null;
        };

        const findScopedActionButton = (inputEl) => {
            const matchActionButton = (root) =>
                Array.from(root.querySelectorAll('button, a, div[role="button"]')).find(el => {
                    if (el.offsetParent === null) return false;
                    const txt = el.textContent.trim();
                    return /^(Subscribe|Add|订阅|添加)$/i.test(txt);
                }) || null;

            const explicitScope = inputEl.closest('[role="dialog"], form, .modal, [class*="modal" i], [class*="dialog" i]');
            if (explicitScope) {
                return matchActionButton(explicitScope);
            }

            let cur = inputEl.parentElement;
            for (let i = 0; i < 4 && cur && cur !== document.body; i++) {
                const btn = matchActionButton(cur);
                if (btn) return btn;
                cur = cur.parentElement;
            }
            return null;
        };

        let attempts = 0;
        const maxAttempts = 25; // 最多轮询约 10 秒等待 Inoreader 前端渲染完成
        let addTriggered = false;

        const addFeedSelectors = [
            'input[placeholder*="Add feed" i]',
            'input[placeholder*="URL" i]',
            'input[placeholder*="订阅" i]'
        ];
        const dialogSearchSelectors = [
            'input#search_input',
            'input[name="search"]',
            'input[placeholder*="Search" i]',
            'input[placeholder*="搜索" i]',
            'input[type="search"]'
        ];
        const postTriggerSelectors = [
            'input#search_input',
            'input[name="search"]'
        ];

        const tryAutoSubscribe = setInterval(() => {
            attempts++;

            // 1. 优先查找 Add feed 专用输入框或弹层内输入框，避免误填全局文章搜索框
            let targetInput = findVisibleInput(document, addFeedSelectors);
            if (!targetInput) {
                const dialogs = document.querySelectorAll('[role="dialog"], .modal, [class*="modal" i], [class*="dialog" i]');
                for (const dlg of dialogs) {
                    if (dlg.offsetParent === null) continue;
                    targetInput = findVisibleInput(dlg, dialogSearchSelectors);
                    if (targetInput) break;
                }
            }
            if (!targetInput && addTriggered) {
                targetInput = findVisibleInput(document, postTriggerSelectors);
            }

            if (targetInput) {
                clearInterval(tryAutoSubscribe);
                GM_deleteValue(PENDING_FEED_KEY);
                GM_deleteValue(PENDING_TIME_KEY);

                targetInput.focus();
                setNativeValue(targetInput, feedUrl);

                // 稍等前端状态同步后提交回车，并仅在输入框所属弹层/表单范围内尝试点击确认按钮
                setTimeout(() => {
                    submitEnter(targetInput);

                    setTimeout(() => {
                        const actionBtn = findScopedActionButton(targetInput);
                        if (actionBtn) actionBtn.click();
                    }, 900);
                }, 250);
                return;
            }

            // 2. 若输入框未展开，尝试点击侧边栏添加订阅按钮或触发 Inoreader 快捷键 'a'
            if (attempts === 3) {
                addTriggered = true;
                const addTrigger = Array.from(document.querySelectorAll('button, a, div[role="button"]')).find(el => {
                    if (el.offsetParent === null) return false;
                    const attrLabel = (el.getAttribute('aria-label') || el.title || '').trim();
                    if (/add feed|添加订阅|新增订阅/i.test(attrLabel)) return true;
                    const txt = el.textContent.trim();
                    return txt.length <= 20 && /^(add feed|添加订阅|新增订阅)$/i.test(txt);
                });
                if (addTrigger) {
                    addTrigger.click();
                } else {
                    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', keyCode: 65, bubbles: true }));
                }
            }

            if (attempts >= maxAttempts) {
                clearInterval(tryAutoSubscribe);
                GM_deleteValue(PENDING_FEED_KEY);
                GM_deleteValue(PENDING_TIME_KEY);
            }
        }, 400);

        return;
    }

    // =========================================================================
    // 第二部分：在 GitHub 仓库主页渲染 RSS Feeds 区块
    // =========================================================================
    GM_addStyle(`
        #github-rss-helper {
            padding-top: 16px;
            margin-top: 16px;
            border-top: 1px solid var(--borderColor-muted, var(--color-border-muted, #d0d7de));
        }
        .rss-title {
            font-size: 14px;
            font-weight: 600;
            margin-bottom: 12px;
            color: var(--fgColor-default, var(--color-fg-default, #1f2328));
        }
        .rss-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 10px;
        }
        .rss-label {
            font-size: 12px;
            font-weight: 500;
            color: var(--fgColor-default, var(--color-fg-default, #1f2328));
        }
        .rss-btns {
            display: flex;
            gap: 6px;
        }
        .rss-btn {
            padding: 3px 10px;
            font-size: 11px;
            font-weight: 500;
            border-radius: 6px;
            background-color: var(--button-default-bgColor-rest, var(--color-btn-bg, #f6f8fa));
            border: 1px solid var(--button-default-borderColor-rest, var(--color-btn-border, rgba(31,35,40,0.15)));
            color: var(--button-default-fgColor-rest, var(--color-btn-text, #24292f));
            cursor: pointer;
            text-decoration: none;
            line-height: 1.2;
            box-shadow: var(--shadow-resting-small, 0 1px 0 rgba(27,31,36,0.04));
        }
        .rss-btn:hover {
            background-color: var(--button-default-bgColor-hover, var(--color-btn-hover-bg, #f3f4f6));
            text-decoration: none;
        }
        .rss-btn.rss-btn-error {
            color: #cf222e;
            border-color: #cf222e;
        }
    `);

    const FEED_TYPES = [
        { id: 'show_tags', label: 'Tags', suffix: 'tags.atom', defaultEnabled: true },
        { id: 'show_releases', label: 'Releases', suffix: 'releases.atom', defaultEnabled: true },
        { id: 'show_issues', label: 'Issues', suffix: 'issues.atom', defaultEnabled: true },
        { id: 'show_commits', label: 'Commits', suffix: 'commits.atom', defaultEnabled: false }
    ];

    const RESERVED_FIRST_SEGMENTS = new Set([
        'settings', 'orgs', 'organizations', 'sponsors', 'topics', 'collections',
        'trending', 'login', 'signup', 'search', 'marketplace', 'explore',
        'notifications', 'issues', 'pulls', 'codespaces', 'features', 'enterprise',
        'pricing', 'about', 'security', 'team', 'solutions', 'resources'
    ]);

    function getRepoInfo() {
        const pathParts = window.location.pathname.split('/').filter(Boolean);
        if (pathParts.length !== 2) return null;
        if (RESERVED_FIRST_SEGMENTS.has(pathParts[0].toLowerCase())) return null;

        const meta = document.querySelector('meta[name="octolytics-dimension-repository_nwo"]');
        const nwo = meta && meta.content;
        const expectedNwo = `${pathParts[0]}/${pathParts[1]}`.toLowerCase();
        if (nwo && nwo.includes('/') && nwo.toLowerCase() === expectedNwo) {
            const [owner, repo] = nwo.split('/');
            if (owner && repo) return { owner, repo };
        }

        const hasRepoDOM =
            document.querySelector('[data-testid="repository-container-header"]') ||
            document.querySelector('#repository-container-header') ||
            document.querySelector('#repo-content-pjax-container') ||
            document.querySelector('#repo-content-turbo-frame') ||
            document.querySelector('meta[name="hovercard-subject-tag"][content^="repository:"]');

        if (hasRepoDOM) {
            return { owner: pathParts[0], repo: pathParts[1] };
        }

        return null;
    }

    function findSidebar() {
        const directSelectors = [
            'div[data-position="end"] [data-component="SplitPageLayout.Pane"]',
            '[data-testid="repository-sidebar"]',
            'aside[aria-label="Repository sidebar"]',
            '.Layout-sidebar',
            '.BorderGrid',
            'div[data-testid="sidebar"]'
        ];

        for (const sel of directSelectors) {
            const el = document.querySelector(sel);
            if (el) {
                return sel === '.BorderGrid' ? (el.parentElement || el) : el;
            }
        }

        const headings = document.querySelectorAll('h2, h3');
        for (const h of headings) {
            const text = h.textContent.trim();
            if (text === 'About' || text === 'Releases') {
                const pane =
                    h.closest('[data-component="SplitPageLayout.Pane"]') ||
                    h.closest('.Layout-sidebar') ||
                    h.closest('.BorderGrid')?.parentElement ||
                    h.closest('aside');
                if (pane) return pane;
            }
        }

        return null;
    }

    function inject() {
        const info = getRepoInfo();
        const existing = document.getElementById('github-rss-helper');

        if (!info) {
            if (existing) existing.remove();
            return;
        }

        const { owner, repo } = info;
        const repoFullName = `${owner}/${repo}`;

        if (existing) {
            if (existing.dataset.repo === repoFullName) return;
            existing.remove();
        }

        const sidebar = findSidebar();
        if (!sidebar) return;

        const container = document.createElement('div');
        container.id = 'github-rss-helper';
        container.dataset.repo = repoFullName;

        const titleEl = document.createElement('div');
        titleEl.className = 'rss-title';
        titleEl.textContent = 'RSS Feeds';
        container.appendChild(titleEl);

        let hasActive = false;
        FEED_TYPES.forEach(feed => {
            if (!GM_getValue(feed.id, feed.defaultEnabled)) return;
            hasActive = true;
            const url = `https://github.com/${owner}/${repo}/${feed.suffix}`;

            const item = document.createElement('div');
            item.className = 'rss-item';

            const label = document.createElement('span');
            label.className = 'rss-label';
            label.textContent = feed.label;

            const btns = document.createElement('div');
            btns.className = 'rss-btns';

            const queueInoreaderFeed = () => {
                // 写入跨站任务，供 Inoreader 标签页自动接力填入并订阅
                GM_setValue(PENDING_FEED_KEY, url);
                GM_setValue(PENDING_TIME_KEY, Date.now());
            };

            const inoreaderLink = document.createElement('a');
            inoreaderLink.href = 'https://www.inoreader.com/';
            inoreaderLink.target = '_blank';
            inoreaderLink.rel = 'noopener noreferrer';
            inoreaderLink.className = 'rss-btn';
            inoreaderLink.textContent = 'Inoreader';
            inoreaderLink.addEventListener('click', queueInoreaderFeed);
            inoreaderLink.addEventListener('auxclick', (e) => {
                if (e.button === 1) queueInoreaderFeed();
            });

            const DEFAULT_COPY_LABEL = 'Copy';
            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'rss-btn copy-rss';
            copyBtn.dataset.url = url;
            copyBtn.textContent = DEFAULT_COPY_LABEL;

            let resetTimer = null;
            copyBtn.addEventListener('click', (e) => {
                e.preventDefault();
                clearTimeout(resetTimer);
                navigator.clipboard.writeText(url)
                    .then(() => {
                        copyBtn.textContent = 'OK!';
                        copyBtn.classList.remove('rss-btn-error');
                        resetTimer = setTimeout(() => {
                            copyBtn.textContent = DEFAULT_COPY_LABEL;
                        }, 1000);
                    })
                    .catch(() => {
                        copyBtn.textContent = '失败';
                        copyBtn.classList.add('rss-btn-error');
                        resetTimer = setTimeout(() => {
                            copyBtn.textContent = DEFAULT_COPY_LABEL;
                            copyBtn.classList.remove('rss-btn-error');
                        }, 1500);
                    });
            });

            btns.appendChild(inoreaderLink);
            btns.appendChild(copyBtn);
            item.appendChild(label);
            item.appendChild(btns);
            container.appendChild(item);
        });

        if (!hasActive) return;

        sidebar.appendChild(container);
    }

    FEED_TYPES.forEach(type => {
        const enabled = GM_getValue(type.id, type.defaultEnabled);
        GM_registerMenuCommand(`${enabled ? '✅' : '❌'} ${type.label}`, () => {
            GM_setValue(type.id, !GM_getValue(type.id, type.defaultEnabled));
            location.reload();
        });
    });

    let timer = null;
    function scheduleInject() {
        clearTimeout(timer);
        timer = setTimeout(inject, 250);
    }

    const observer = new MutationObserver(scheduleInject);
    observer.observe(document.documentElement, { childList: true, subtree: true });

    ['turbo:load', 'turbo:render', 'pjax:end'].forEach(eventName => {
        document.addEventListener(eventName, scheduleInject);
    });
    window.addEventListener('popstate', scheduleInject);

    inject();
})();
