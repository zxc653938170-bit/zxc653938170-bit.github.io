# 个人作品集 · GitHub Pages 仓库

本仓库是 GitHub Pages 站点 **https://zxc653938170-bit.github.io/** 的唯一发布源。

## 在线入口

- **一石成形 · 雕塑人格工坊（M17，当前主推版本）**：https://zxc653938170-bit.github.io/m17/index.html （短路径 `/m17/` 也可打开）
- 前作 M16（M17 页面右上角可跳转）：https://zxc653938170-bit.github.io/m16/index.html
- 贺兰山滑雪 POV（原有项目，保留不动）：https://zxc653938170-bit.github.io/helan-ski/

## 以后怎么改、怎么版本更新（GitHub 为准）

从 2026-12-24 起，**M17 的正式修改以本 GitHub 仓库为准**，不再以本机未纳入 Git 的旧目录 `E:\AI漫剧\mbti-portrait-demo` 为发布源。

### 方式 A：直接在 GitHub 网页修改（最快）

1. 在仓库 https://github.com/zxc653938170-bit/zxc653938170-bit.github.io 打开要改的文件：
   - 页面与交互：`m17/index.html`、`m17/app.js`、`m17/style.css`
   - 雕刻舞台与动画模块：`m17/stage/`
   - 题库与计分：`scales.js`；人物文案：`profiles.js`
2. 点右上角铅笔 **Edit this file**，修改后 **Commit changes**（小步修改可直接提交到 `main`；大改动建议先开分支/PR 看自动测试）。
3. 推送到 `main` 后，GitHub Actions（`Verify and Deploy Pages`）会**自动运行**：
   - 计分单元测试 `node tests/scales.cjs`
   - 静态资源引用检查 `node tools/check-static-assets.mjs`
   - 完整 Chromium 浏览器回归 `python tools/verify-m17-full.py`（16 人格 GLB、撤销动画、揭晓动画、移动端视口、字体加载、0 个 HTTP 4xx/5xx）
4. **测试通过后才会自动发布到 GitHub Pages**。测试失败不会发布坏版本，失败原因和截图在 Actions 运行记录里下载。

### 方式 B：本地修改后推送（适合让 Codex / WorkBuddy 改）

本地克隆目录（同一物理位置，`C:\Users\1\Documents` 是指向 `D:\Users\1\Documents` 的联接）：

```text
D:\Users\1\Documents\ChatGPT\游戏\pages-m17-deploy
```

```bash
cd "D:\Users\1\Documents\ChatGPT\游戏\pages-m17-deploy"
git pull origin main
# ...修改文件...
node tests/scales.cjs
node tools/check-static-assets.mjs
python tools/verify-m17-full.py
git add -A
git commit -m "m17: 描述本次修改"
git push origin main
```

### 打版本号与回滚

每次正式发布打一个语义化版本标签（`m17-v主版本.次版本.修订号`）：

```bash
# 推送 main 且 Actions 全绿后：
gh release create m17-v1.0.1 --target main --title "M17 v1.0.1" --notes "本次更新内容"
```

- 查看历史版本：https://github.com/zxc653938170-bit/zxc653938170-bit.github.io/releases
- 紧急回滚到上一个好版本（不丢历史记录）：

```bash
git revert <有问题的commit哈希>
git push origin main
```

## 目录说明

| 路径 | 作用 | 修改注意 |
|---|---|---|
| `m17/` | 当前主版本“一石成形”页面、舞台、6 个雕塑/工匠模型 | 主战场 |
| `m16/` | 16 个人格 GLB 模型（`models/`）、Three.js（`vendor/`）、M17 复用的舞台模块（`stage/`）、M16 前作页面 | **M17 运行依赖 `m16/`**，不要删 `m16/models` 或 `m16/vendor` |
| `scales.js` / `profiles.js` / `fonts.css` | 根目录共享题库、人物资料、字体声明 | 被 M16/M17 共用 |
| `assets/` | M17/M16 用到的 4 个 woff2 字体、OFL 字体许可证、`edition.js` | 字体许可证文件需保留 |
| `tests/`、`tools/` | 自动化测试与检查脚本（不直接作为页面入口） | 修改逻辑后同步更新测试 |
| `helan-ski/` | 原有滑雪作品 | 非相关需求不要改动 |

给 AI 助手（Codex 等）的额外约定见 [`AGENTS.md`](./AGENTS.md)。
