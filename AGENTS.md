# GitHub-first 协作契约（本仓库为唯一事实源）

## 核心原则

1. **GitHub 仓库优先**：本仓库 `zxc653938170-bit/zxc653938170-bit.github.io` 是 M17 线上版本与后续修改的唯一正式来源。
   - 线上地址：`https://zxc653938170-bit.github.io/m17/index.html`
   - 本机旧目录 `E:\AI漫剧\mbti-portrait-demo` 没有 `.git`，只是历史工作目录；**不要**再直接改它并只在本机 `127.0.0.1` 预览交付。若要参考其中的未发布探索稿，先比对差异，再合入本仓库并通过测试。
2. **不要发本机临时预览地址代替交付**：交付给用户的是 GitHub Pages 正式链接，或本仓库对应的 PR / Actions 运行 / Release 链接。

## 关键目录与不可破坏依赖

- `m17/`：当前主推版本（一石成形 · 雕塑人格工坊）。
- `m16/`：**不只是旧页面**。`m17` 运行依赖 `m16/models/*.glb`（16 个人格模型）、`m16/vendor/`（Three.js 与 GLTFLoader）、`m16/stage/`（部分舞台模块）、`m16/favicon.svg`。删除或移动 `m16` 会直接弄坏 M17。
- `scales.js`、`profiles.js`、`fonts.css` 在仓库根目录，被 `m16` 与 `m17` 共用；`fonts.css` 引用 `assets/*.woff2`。
- `helan-ski/` 是站点已有的其他作品，非明确需求不要修改或删除。

## 提交前必跑验收

```bash
node tests/scales.cjs
node tools/check-static-assets.mjs
python tools/verify-m17-full.py
```

- 本机 Python 若默认环境没有 Playwright，使用 `C:\Users\1\AppData\Local\Programs\Python\Python312\python.exe`（已装 `playwright==1.60.0`、`pillow==13.0.0` 及 Chromium）。
- 测试不仅看 JS 异常：还断言 `Print` / `Text` / `Folio` 字体真实加载、全部页面请求无 HTTP 4xx/5xx、16 个人格 GLB 真实揭晓、移动端无横向溢出、`m16` 与根目录画廊链接可用。
- 测试产物写在 `output/`，已被 `.gitignore` 忽略，**不要提交进仓库**（避免把测试截图发布到 Pages）。

## 版本更新与发布流程

- GitHub Pages 已配置为 **GitHub Actions 工作流发布**（workflow `.github/workflows/pages.yml`），不再是无检查直发的 legacy 模式。
- `push` 到 `main` 或向 `main` 提 PR 都会先跑 `verify` job；PR 只测不发，`main` 测试通过后才执行 `deploy` job 发布。
- 合并/推送前确保 `main` 最新：`git pull --ff-only origin main`。禁止用 `git push --force` 覆盖他人或线上已发布提交。
- 正式发布后打带前缀的版本标签并创建 GitHub Release，例如 `m17-v1.0.1`：

```bash
gh release create m17-v1.0.1 --target main --title "M17 v1.0.1" --notes "简要列出改动与验证结果"
```

- 线上回验：

```bash
python tools/verify-m17-full.py --base-url https://zxc653938170-bit.github.io
```
