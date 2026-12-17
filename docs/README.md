# dsh-novel-writer · 宣传页 + 技术文档

完整版本变更见 [CHANGELOG.md](../CHANGELOG.md)。站点维护历史已并入仓库 CHANGELOG.md，本页不再单独保留。

`dsh-novel-writer` 插件的宣传站与工具技术文档。纯静态、零依赖、零构建、零外链阻塞，双击 `index.html` 即可离线打开；部署到 HTTP/HTTPS 后自动启用悬停预取与 PJAX 软导航。

线上地址：<https://siweina.github.io/dsh-novel-writer/>（GitHub Pages，发布源即本目录）。

## 目录结构

```text
index.html                 产品宣传页（双主题 / 实时工作台预览 / 四阶段闭环 / 9 工具能力卡 / 512 维气质云示意 / 安装与 FAQ）
styles.css                 共享设计令牌（浅色宣纸纯白 + 深色深夜书房）与主页样式
theme.js                   共享双主题引擎（localStorage 跨页同步 + View Transitions 圆形扩散 + 低动效降级）
script.js                  宣传页交互（零重排滚动监听 / 场景切换 / 分类筛选 / 微软商店悬停浮卡 / 瞬时内联展开 / 复制）
sitemap.xml                站点地图（主页 + 文档总览 + 9 篇工具页）
README.md                  本文件
releasing.md               发布门禁与站点版本同步说明
tools/
  index.html               技术文档总览（9 工具分组筛选 + v8.4→v9.0 迁移对照 + 选型表 + 共同约定）
  docs.css                 文档三栏样式（侧栏过滤 / 正文排版 / 响应式表格 / 右侧目录 / Ctrl+K 搜索面板）
  docs.js                  文档引擎（9 工具唯一数据源 / 侧栏 / Ctrl+K 搜索 / 悬停预取 + LRU 缓存 + PJAX 软导航）
  novel-*.html             9 个工具技术子页面（与 docs.js 中 TOOLS 数组一一对应）
```

## v9.0 文档口径

- 工具页参数表由真实注册 schema 生成，覆盖每个属性的类型、枚举与条件必填语义。
- 站点 JSON-LD 的 `softwareVersion` 暂随当前 `package.json` 保持 `8.4.0`；正文描述 v9.0 架构能力，版本号由后续 `bump-version.mjs` 统一同步。
- 9 篇工具页为：`novel-library`、`novel-brief`、`novel-write`、`novel-review`、`novel-style`、`novel-bible`、`novel-plot`、`novel-search`、`novel-system`。
- 旧 21 篇工具页已删除；侧栏、Ctrl+K 搜索、上下页、站点地图与所有内部链接只引用现存 9 篇。

## 性能优化设计

1. **零延迟文档切换（HTTP/HTTPS）**：悬停或键盘聚焦文档链接时后台预取并解析缓存，点击直接替换 `<article class="doc">`、面包屑、侧栏选中态、上下页与右侧目录；`file://` 自动回退原生跳转。
2. **主页到文档预取**：通过 Speculation Rules 或 `<link rel="prefetch">` 在悬停时预取目标文档。
3. **移除高开销排版与重排陷阱**：长区块、表格、代码块与折叠项启用 `content-visibility: auto`；能力卡使用点击瞬时内联展开 + 分类筛选；进度条与光谱条使用 GPU 合成属性。
4. **全站零外链字体与外部徽章图片请求**：离线与国内网络均可秒开。

## 本地预览

直接双击 `index.html`，或启动任意本地静态服务验证 PJAX 软导航与剪贴板行为：

```bash
npx serve .
# 或
python -m http.server 8080
```

## 发版门禁提醒

`tools/bump-version.mjs` 与 `tools/check-release.mjs` 会校验并同步：

- 全部 11 个 HTML 页面（`docs/index.html`、`docs/tools/index.html`、9 个 `docs/tools/novel-*.html`）JSON-LD 中的 `"softwareVersion":"x.y.z"`；
- `docs/index.html` 顶栏可见徽章 `<span class="brand__ver">vx.y.z</span>`；
- `docs/tools/index.html` 顶部可见版本行 `<p class="doc__version">当前版本 <code>x.y.z</code>`。

改完站点或发版前请运行 `node tools/check-release.mjs` 复验。
