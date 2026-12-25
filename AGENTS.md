# AGENTS.md — 给 AI 编程助手的项目说明

本文件写给任何 AI 编程工具（Codex、Cursor、GitHub Copilot、Claude Code、Gemini CLI、Windsurf 等）和人类开发者。
动手修改前请先读完。`CLAUDE.md`、`GEMINI.md`、`.github/copilot-instructions.md` 都只是指向本文件的入口。

## 项目是什么

Evelyn Gao 的个人作品集网站：UI 设计师，单页静态网站，中英双语，浅色主题。
纯 HTML / CSS / 原生 JavaScript，**没有框架、没有打包器**；只用 Node 脚本做构建、图片压缩和自动检查。
网站的主人通过对话提需求（多为中文、附截图），改动要小步、可预览、可验证。

## 环境与命令

- Node.js ≥ 22（脚本用到全局 `fetch` 和 `WebSocket`）
- Google Chrome（`npm run check` 和 `npm run images` 会启动无界面 Chrome；路径不在默认位置时设置环境变量 `CHROME_PATH`）

| 命令 | 作用 |
|---|---|
| `npm install` | 安装唯一的依赖 `subset-font`（首次使用） |
| `npm run images` | `originals/<文件夹>/` 原图 → `src/images/<文件夹>/*.webp`（`hero` 宽 720px，其余 1600px；已是最新的跳过） |
| `npm run build` | `src/` → `dist/`（先清空 `dist/`） |
| `npm run preview` | 本地预览 `dist/`：http://localhost:4173 |
| `npm run check` | 无界面 Chrome 自动检查（需先 build） |
| `npm test` | build + check。**每次改完都必须跑，并保证 `All checks passed.`** |

## 目录与职责

```
src/                    唯一需要编辑的源码
  index.html            页面结构与固定文案（标题、自我介绍、联系文案）
  css/style.css         全部样式（设计变量在 :root）
  js/content.js         可替换内容：姓名、邮箱、照片、首屏图片分组、项目、合作公司
  js/main.js            交互：作品列表、合作公司轮播、项目弹窗、第二屏挑图与视差、人像飞入 About
  js/magnetic.js        磁吸按钮（独立脚本，最后加载）
  images/               网页用图（大多由 npm run images 生成，别手动放大图）
  fonts/                字体 .ttf 与 OFL 许可证（构建时子集化为 woff2）
  favicon.svg           网站图标（logo 标记与它是同一图形，见下）
  vendor/cosmos-main.js 动效实验原始代码，构建时按字符串标记截取，**不要修改**
originals/              原图（不发布）
scripts/
  build.cjs             构建
  hero-motion.js        首屏隧道、入场时间轴、滚动叙事（构建时拼进 dist/js/main.js）
  images.cjs            图片压缩（借助 Chrome 的 canvas）
  check.cjs             自动检查（断言列表即行为规范）
  chrome.cjs            启动无界面 Chrome，被 check/images 共用
  serve.cjs             静态服务器（no-cache）
dist/                   构建产物，部署时上传；**不要手改，也不要往里放文件**（每次构建都会清空）
```

## 构建标记（不要删、不要改名）

- `src/index.html` 中的 `<!-- BUILD:FONT_PRELOAD -->`：注入字体预加载
- `src/css/style.css` 中的 `/* BUILD:FONT_FACES */`：注入 `@font-face`
- `src/js/main.js` 中的 `/* TUNNEL_CODE */`：注入首屏动效代码
- `scripts/hero-motion.js` 中的 `/* REUSED_MOTION */`：注入从 vendor 截取的时间轴与缓动
- 注释里不要出现以上标记文字，否则会被误替换。
- `content.js`、`main.js`、拼接后的动效代码在页面里**共享全局作用域**（经典 `<script>`，不是模块）。

## 设计规范

- 颜色只用 `:root` 变量：`--bg #ffffff`、`--ink #333333`（标题）、`--muted #666666`（描述）、`--line`、`--panel`、`--accent #e0ff82`（荧光绿，只用作深色文字的底色）、`--accent-ink #4f6b00`（绿色文字）。
- 字体：
  - 首屏 `HELLO! I'm`、第二屏英文标题用 Urbanist（第二屏斜体部分用 Times New Roman 斜体）
  - 首屏名字 *Evelyn Gao.* 用 Times New Roman 斜体
  - 其余板块标题 `.section-title` 用 Times New Roman 正体
  - 界面文字用 Inter，logo 文字用 Stack Sans Headline
  - 中文用系统字体，`.cn` 统一 16px、字距 .04em
- 除首屏外所有板块标题字号统一用 `--title-size`；不要给单个标题另设字号。
- 断点：`max-width:700px` 为手机布局。
- 中文句子用 `<span class="nowrap">` 按短语包起来，只在标点处换行，避免孤字。
- logo 标记（`.wordmark::before`）与 `favicon.svg` 是同一图形：深色圆角底 `#111112` 加荧光绿菱形。改一个要同步改另一个。
- 滚动条全局隐藏，滚动功能保留。
- 所有动效都要尊重 `prefers-reduced-motion`；触屏不做悬停效果。

## 内容与图片流程

- 改文字、姓名、项目、合作公司：只改 `src/js/content.js`（固定文案在 `src/index.html`）。
- 首屏飞过的 34 个方块：`content.tunnelImages.{portrait,landscape,square}` 三组，竖 15 个（2:3、3:4、4:5）、横 10 个（4:3、5:4）、方 9 个（1:1）。图片只进同形状的方块；空组保持占位色。
- 第二屏装饰方块：目前从首屏图片里按方块的横竖比例挑图，互不重复，个人照片那块不动；方块比例随屏幕变化，尺寸变了会重新挑。
- 加图流程：原图放进 `originals/hero/` → `npm run images` → 把生成的 `images/hero/xxx.webp` 路径填进 `content.js` 对应分组 → `npm test`。
- 文件名会被转成小写，空格换成 `-`。

## 修改约定

1. 改 `src/` 和 `scripts/`，绝不手改 `dist/`。
2. 行为改动要同步更新 `scripts/check.cjs` 的断言；断言就是需求的记录，不要为了让测试通过而删掉无关断言。
3. 注释和文档用中文，与现有风格一致；代码标识符用英文。
4. 改完 `npm test`；涉及视觉的改动，用 `npm run preview` 在桌面宽度和手机宽度（375px）各看一遍。
5. 新增依赖前先确认必要性；目前刻意保持零运行时依赖。
6. `src/fonts/newsreader.ttf` 目前没有被构建使用，可忽略。

## 部署

推送到 GitHub 的 `main` 分支后，`.github/workflows/deploy.yml` 会自动构建并发布到 GitHub Pages（只构建不检查，所以推送前必须在本机跑过 `npm test`）。
站点在子路径（`用户名.github.io/仓库名/`）下运行，所有资源路径必须保持相对路径，不要写以 `/` 开头的绝对路径。
也可以把 `npm run build` 生成的 `dist/` 上传到任意静态托管。
