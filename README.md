# Evelyn Gao — 个人作品集网站

UI 设计师作品集，单页静态网站，中英双语。

需要 Node.js 22 或更高版本，以及 Google Chrome（自动检查和图片压缩会用到）。

**用 AI 工具修改本项目**：先让它阅读根目录的 [AGENTS.md](AGENTS.md)，里面写明了目录职责、构建标记、设计规范和修改约定。Codex、Cursor、GitHub Copilot 会自动读取它；Claude Code 读 `CLAUDE.md`、Gemini CLI 读 `GEMINI.md`，这两个文件都指向 AGENTS.md。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm install` | 首次使用时安装构建依赖（只需一次） |
| `npm run images` | 把 `originals/` 里的原图压缩成网页用的 WebP，放进 `src/images/` |
| `npm run build` | 把 `src/` 构建到 `dist/` |
| `npm run dev` | 启动图片和内容预览，打开 http://localhost:4173 |
| `npm run preview` | 本地预览 `dist/`，打开 http://localhost:4173 |
| `npm run check` | 用无界面 Chrome 自动检查字体、布局、动效和交互 |
| `npm test` | 构建并检查 |

## 改内容

几乎所有内容都在 **`src/js/content.js`**：姓名、邮箱、照片、首屏图片、项目、合作公司。
图片放进 `src/images/`，在 `content.js` 里写 `'images/文件名.jpg'`。启动 `npm run dev` 后，更换图片或编辑 `content.js`，保存并刷新网页即可。
设计稿导出的大图先放进 `originals/` 的子文件夹（首屏用图放 `originals/hero/`），运行 `npm run images` 会缩小并转成 WebP 存到 `src/images/` 的同名子文件夹：`hero` 宽 720px，其他宽 1600px。
首屏图片按比例分三组填写（`tunnelImages.portrait / landscape / square`），竖图只进竖方块、横图只进横方块、方图只进方块；每组 3–5 张即可，空着的组保持占位色，可以一组一组地换。

页面上的固定文案（标题、自我介绍等）在 `src/index.html`。

## 目录结构

```
src/                 源文件（只改这里）
├─ index.html        页面结构
├─ css/style.css     样式
├─ js/content.js     网站内容
├─ js/main.js        交互逻辑（作品列表、合作公司轮播、弹窗、第二屏挑图、人像飞入）
├─ js/magnetic.js    磁吸按钮
├─ images/           照片与作品图
├─ fonts/            字体原文件（.ttf）与 OFL 许可证
├─ favicon.svg       网站图标
└─ vendor/cosmos-main.js   动效实验的原始代码，构建时从中截取时间轴与缓动
originals/           原图（不会发布，npm run images 从这里生成 src/images/）
scripts/
├─ build.cjs         构建脚本
├─ images.cjs        图片压缩
├─ chrome.cjs        启动无界面 Chrome（检查和图片压缩共用）
├─ hero-motion.js    首屏隧道与入场过渡（构建时拼进 main.js）
├─ serve.cjs         本地预览服务器
└─ check.cjs         自动检查
AGENTS.md            给 AI 编程工具的项目说明（CLAUDE.md、GEMINI.md、.github/copilot-instructions.md 指向它）
dist/                构建结果，上线时上传这个文件夹（不要手改，每次构建会清空重建）
```

## 构建做了什么

- 把 `scripts/hero-motion.js` 和从 `src/vendor/cosmos-main.js` 截取的动效代码拼进 `dist/js/main.js`
- 把字体裁成拉丁字符子集并转成 woff2（约 2 MB → 360 KB）；中文使用系统字体
- 复制 HTML、CSS、内容文件、图标和图片

## 字体

Inter、Inter Tight、Stack Sans Headline、Urbanist，均为 SIL Open Font License，许可证随字体一起放在 `fonts/` 下。
首屏斜体名字和各板块标题使用系统自带的 Times New Roman（Windows、macOS、iOS 自带；安卓等没有它的设备会用系统默认衬线字体代替）。
