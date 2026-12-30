# Greasy Fork 油猴脚本合集

个人维护的 Tampermonkey 用户脚本集合，用于增强日常常用网站的浏览体验。

## 脚本列表

| 脚本 | 版本 | 适用站点 | 功能简介 |
|------|------|----------|----------|
| [4d4y-open-in-new-tab.js](./4d4y-open-in-new-tab.js) | 1.4 | 4D4Y 论坛 | 帖子标题点击在新标签页打开 |
| [cnblogs-plus.js](./cnblogs-plus.js) | 1.5 | 博客园 | 自动展开代码块 + 文章标题新标签页打开 |
| [flag-emoji.js](./flag-emoji.js) | 3.1 | 全部站点（仅 Windows） | 修复 Windows Chrome / Edge 国旗 Emoji 显示为字母的问题（按需加载字体） |
| [github-rss-inoreader-helper.js](./github-rss-inoreader-helper.js) | 1.6 | GitHub / Inoreader | 侧边栏注入 RSS 订阅区域，支持跨站自动导入 Inoreader & 复制 URL |
| [hupu-plus.js](./hupu-plus.js) | 1.4 | 虎扑 | 手机版自动跳转 PC 网页版 + 回帖表情包自动缩小（可点击查看原图） |
| [x-bird-logo.js](./x-bird-logo.js) | 1.5 | X (Twitter) | 修复用户名小鸟图标 (U+EA00) 与 Apple Logo (U+F8FF) 显示异常 |
| [x-time.js](./x-time.js) | 1.6 | X (Twitter) | 基于 Snowflake ID 动态绝对时间格式化（今天/今年/往年） |

## 安装方式

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 浏览器扩展
2. 点击上方脚本链接，进入源码页面
3. 复制全部内容，在 Tampermonkey 中新建脚本并粘贴保存

或直接将 `.js` 文件拖入 Tampermonkey 管理面板导入。

## 脚本详情

### 4D4Y 论坛帖子新标签页打开

- **文件**: `4d4y-open-in-new-tab.js`
- **匹配**: `*://www.4d4y.com/forum/forumdisplay.php*`

强制 4D4Y 论坛帖子列表中的标题链接在新标签页打开，避免覆盖当前页面。为链接添加 `target="_blank"` 和 `rel="noopener noreferrer"`，支持 `MutationObserver` 适配动态加载。

---

### 博客园体验增强 (Cnblogs Plus)

- **文件**: `cnblogs-plus.js`
- **匹配**: `*://www.cnblogs.com/*`

两个功能合一：

1. **自动展开代码块** — 博客园折叠状态的代码块自动点击展开，无需手动逐个点击。
2. **标题新标签页打开** — 博主主页的文章标题链接在新标签页打开（官方首页跳过此功能，但代码展开仍然生效）。

通过 `MutationObserver` + 防抖，覆盖异步加载和无限滚动场景。

---

### Windows 国旗 Emoji 修复器

- **文件**: `flag-emoji.js`
- **匹配**: `*://*/*`（仅 Windows 生效）

修复 Windows Chrome / Edge 中标准国家旗帜 Emoji（两个区域指示符字符 `U+1F1E6-U+1F1FF`）显示为字母的问题：

- **按需加载字体** — 仅当页面实际检测到国旗 Emoji 时才下载 `TwemojiCountryFlags.woff2`，避免无旗帜页面产生额外请求
- **CSP 友好** — 优先使用 `FontFace` + `ArrayBuffer` 注入字体，失败时自动回退至 `Blob` + `GM_addStyle` 并在加载完成后释放 `ObjectURL`
- **精准包裹与跳过** — 仅包裹国旗字符对并指定回退字体栈，跳过 `<head>`、`<title>`、`<code>`、`<pre>`、`<svg>`、表单元素、`contenteditable` 区域及已包裹节点
- **动态监听** — 通过 `MutationObserver`（`childList` + `characterData`）实时处理动态内容，加载失败时自动断开监听，避免持续重试

---

### GitHub RSS & Inoreader Helper

- **文件**: `github-rss-inoreader-helper.js`
- **匹配**: `https://github.com/*`、`https://www.inoreader.com/*`

在 GitHub 仓库根页面（`/owner/repo`）的右侧边栏注入 RSS 订阅区域（blob/tree/pull 等子页面不注入），支持四种 Feed：

| Feed | URL 后缀 | 默认状态 |
|------|----------|----------|
| Tags | `tags.atom` | 开启 |
| Releases | `releases.atom` | 开启 |
| Issues | `issues.atom` | 开启 |
| Commits | `commits.atom` | 关闭（更新频繁，减少噪音） |

每个 Feed 提供两个操作：
- **Inoreader** — 打开 Inoreader 并通过 `GM_setValue` 跨站接力（60 秒内有效），在 Add Feed 输入框中自动填入并尝试提交订阅（支持左键与中键新开标签页）
- **Copy** — 复制 RSS 链接到剪贴板

通过 Tampermonkey 菜单可逐项开关各 Feed 类型。兼容 GitHub 最新 UI（基于 `data-component` / `data-position` 语义化属性定位，不依赖构建哈希变化的 CSS Modules 类名）。仓库根页面通过 `octolytics-dimension-repository_nwo` 元信息与当前 URL 一致性校验识别，软导航后会重新绑定监听并重建侧边栏。

---

### 虎扑体验增强 (Hupu Plus)

- **文件**: `hupu-plus.js`
- **匹配**: `*://m.hupu.com/bbs-share/*`、`*://m.hupu.com/bbs/*`、`https://bbs.hupu.com/*`

两个模块：

1. **手机版 → 网页版自动跳转** — 访问 `m.hupu.com` 的帖子链接时，自动重定向到 `bbs.hupu.com` 的 PC 网页版（`/bbs/` 路径保留页码）。兼容 Google 搜索链接（无 `.html` 后缀）和 App 分享链接。
2. **回帖表情包自动缩小** — 网页版中超过 150px 的回帖表情包图片自动缩小显示，主帖图片保持不变。缩小后点击可查看移除 `x-oss-process` 后的原图，同时正确更新/追加 `image/resize,w_300` 以减少带宽；懒加载节点替换为小图时会自动清理缩放状态。

---

### X (Twitter) 官方小鸟图标修复

- **文件**: `x-bird-logo.js`
- **匹配**: `https://x.com/*`、`https://twitter.com/*`

修复部分系统（如 Windows）或自定义字体环境下用户名中的小鸟图标（`U+EA00`）和 Apple Logo（`U+F8FF`）显示异常的问题。

实现方式：
- 引用 X 官方 Chirp 字体，限定 `unicode-range: U+EA00`
- 主动预加载字体，避免首次渲染时图标闪变
- 仅将 `U+EA00` / `U+F8FF` 字符包裹为独立 `<span>` 并指定对应字体，普通文本保持原继承字体
- 跳过可编辑区域、表单、SVG 及已包裹节点，防止误改
- 监听 `MutationObserver`（`childList` + `characterData`），并在 `TreeWalker` 遍历完成后再替换节点，避免同一批新增 DOM 漏扫

---

### X (Twitter) 动态绝对时间格式化

- **文件**: `x-time.js`
- **匹配**: `https://x.com/*`、`https://twitter.com/*`

兼容新版 X 网页（基于推文 Snowflake ID 解析精确发布时间）与旧版 `<time datetime>` 元素，根据日期智能显示时间格式：

| 时间范围 | 显示格式 | 示例 |
|----------|----------|------|
| 今天 | `HH:mm` | `14:30` |
| 今年（非今天） | `MM-DD HH:mm` | `07-24 14:30` |
| 往年 | `YYYY-MM-DD HH:mm` | `2025-07-24 14:30` |

详情页兼容中文和常见英文日期格式。修改时复用现有文本节点，不替换链接内部 HTML；通过监听 `childList`、`characterData` 和 `attributes` 捕获 X 的动态更新，确保始终显示绝对时间。

## 技术特点

- 所有脚本均使用 IIFE 封装，不污染全局作用域
- 动态内容通过 `MutationObserver` 实时处理，适配 SPA 和异步加载
- 全量扫描型脚本（4D4Y / 博客园 / 虎扑 / GitHub RSS）统一防抖；X 相关脚本按增量 mutation 精准处理以减少闪烁
- 统一添加 `@noframes`、`@updateURL` 与 `@downloadURL`，脚本不会在 iframe 中重复执行（`flag-emoji.js` 使用 Greasy Fork 更新源）
- 兼容各站点最新 UI 变化
- 提交时由 GitHub Actions 自动执行 `node --check` 语法检查、必填元数据（含 `@description` 非空）及本地化标签配对校验（`@name:<lang>` ↔ `@description:<lang>`）

## 作者

GeBron

## License

MIT，详见 [LICENSE](./LICENSE)。
