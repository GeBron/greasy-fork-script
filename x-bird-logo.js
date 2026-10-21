// ==UserScript==
// @name         X (Twitter) 官方小鸟图标修复
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  修复 Windows 等系统上 X (Twitter) 用户名缺失 Chirp 字体导致的 U+EA00 小鸟图标显示为方块的问题
// @author       GeBron
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        none
// @run-at       document-idle
// @noframes
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/x-bird-logo.js
// @downloadURL  https://raw.githubusercontent.com/GeBron/greasy-fork-script/master/x-bird-logo.js
// ==/UserScript==

(function () {
  'use strict';

  const FONT_URL = 'https://abs.twimg.com/fonts/chirp-regular-web.woff2';
  const TARGET_CHAR = '\uEA00';

  const style = document.createElement('style');
  style.textContent = `
    @font-face {
      font-family: 'ChirpBirdGlyph';
      src: url('${FONT_URL}') format('woff2');
      font-weight: 400;
      font-style: normal;
      font-display: block;
      unicode-range: U+EA00;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  // 主动预加载 Chirp 字体
  const preloadFont = new FontFace(
    'ChirpBirdGlyph',
    `url('${FONT_URL}') format('woff2')`,
    { unicodeRange: 'U+EA00' }
  );
  preloadFont
    .load()
    .then((loadedFont) => {
      document.fonts.add(loadedFont);
      if (document.body) scanAndFix(document.body);
    })
    .catch(() => {});

  function fixElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
    const current = getComputedStyle(el).fontFamily;
    // 节点尚未挂载时 computed style 为空，写入会生成无效的内联样式
    if (!current || current.includes('ChirpBirdGlyph')) return;
    el.style.fontFamily = `'ChirpBirdGlyph', ${current}`;
  }

  function hasGlyphText(el) {
    return !!el && Array.from(el.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && node.nodeValue.includes(TARGET_CHAR)
    );
  }

  function scanAndFix(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.nodeValue && node.nodeValue.includes(TARGET_CHAR)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP,
    });

    let node;
    while ((node = walker.nextNode())) {
      fixElement(node.parentElement);
    }
  }

  function start() {
    if (!document.body) {
      requestAnimationFrame(start);
      return;
    }

    scanAndFix(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((n) => {
            if (n.nodeType === Node.ELEMENT_NODE) {
              scanAndFix(n);
            } else if (n.nodeType === Node.TEXT_NODE && n.nodeValue && n.nodeValue.includes(TARGET_CHAR)) {
              fixElement(n.parentElement);
            }
          });
        } else if (mutation.type === 'characterData') {
          const target = mutation.target;
          if (target.nodeValue && target.nodeValue.includes(TARGET_CHAR)) {
            fixElement(target.parentElement);
          }
        } else if (mutation.type === 'attributes') {
          // React 重写 style 会清掉内联字体，检测到小鸟字符时补回
          if (hasGlyphText(mutation.target)) {
            fixElement(mutation.target);
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style'],
    });

    function triggerRescan() {
      [150, 600].forEach((delay) => {
        setTimeout(() => scanAndFix(document.body), delay);
      });
    }

    function wrapHistoryMethod(methodName) {
      const original = history[methodName];
      history[methodName] = function (...args) {
        try {
          return original.apply(this, args);
        } finally {
          triggerRescan();
        }
      };
    }

    wrapHistoryMethod('pushState');
    wrapHistoryMethod('replaceState');
    window.addEventListener('popstate', triggerRescan);
  }

  start();
})();
