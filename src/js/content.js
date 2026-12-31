// 网站内容都集中在这个文件里：姓名、邮箱、图片路径、项目和合作公司。
// 图片放进 src/images/ 文件夹，这里写相对路径，例如 'images/portrait.jpg'。
// tunnelImages 是首屏飞过的图片，按比例分三组：竖图只进竖方块，横图只进横方块，方图只进方块。
//   首屏共 34 个方块：竖 15 个（2:3、3:4、4:5），横 10 个（4:3、5:4），方 9 个（1:1）。
//   每组建议 3–5 张，会在同组方块里轮流使用；某组空着时，这组方块保持占位色。
// 原图放进 originals/hero/，运行 npm run images 会压缩到 src/images/hero/，再把路径填到下面对应的组里。
// hero 图片命名为 hero-比例-两位编号，例如 hero-portrait-01.webp。
// 改完后运行 npm run build，结果在 dist/ 文件夹。
const content = {
  name: 'Your Name',
  email: 'hello@example.com',
  introPhoto: 'images/hero/hero-portrait.png',
  aboutPhoto: '',
  // 第二屏装饰图。填写 images/hero/ 下的相对路径，留空时按方块比例自动挑图。
  introImages: {
    topLeft: 'images/hero/hero-portrait-05.webp', // 左上
    topCenter: 'images/hero/hero-square-01.webp',    // 上方偏左
    topRight: 'images/hero/hero-portrait-02.webp', // 右上
    rightEdge: 'images/hero/hero-landscape-12.webp', // 右上边缘
    leftLower: 'images/hero/hero-landscape-09.webp', // 左侧下方
    bottomLeft: 'images/hero/hero-portrait-06.webp', // 底部偏左，仅桌面显示
    bottomCenter: 'images/hero/hero-landscape-11.webp', // 底部居中，仅桌面显示
    bottomRight: 'images/hero/hero-landscape-13.webp'   // 右下角，仅桌面显示
  },
  tunnelImages: {
    // 竖图（npm run images 从 originals/hero/ 压缩生成，下同）
    portrait: [
      'images/hero/hero-portrait-01.webp',
      'images/hero/hero-portrait-02.webp',
      'images/hero/hero-portrait-03.webp',
      'images/hero/hero-portrait-04.webp'
    ],
    // 横图
    landscape: [
      'images/hero/hero-landscape-01.webp',
      'images/hero/hero-landscape-02.webp',
      'images/hero/hero-landscape-03.webp',
      'images/hero/hero-landscape-04.webp',
      'images/hero/hero-landscape-05.webp',
      'images/hero/hero-landscape-06.webp',
      'images/hero/hero-landscape-07.webp',
      'images/hero/hero-landscape-08.webp',
      'images/hero/hero-landscape-12.webp',
      'images/hero/hero-landscape-10.webp',
      'images/hero/hero-landscape-09.webp'
    ],
    // 方图
    square: [
      'images/hero/hero-square-01.webp',
      'images/hero/hero-square-02.webp',
      'images/hero/hero-square-03.webp',
      'images/hero/hero-square-05.webp'
    ]
  },
  // 合作公司 Logo 放在 src/images/logo/。同名替换后刷新本地开发预览即可。
  // 文件名或格式有变化时，更新对应的 image 路径。name 用于图片替代文字。
  companies: [
    { name: 'Logo 01', image: 'images/logo/logo-01.svg' },
    { name: 'Logo 02', image: 'images/logo/logo-02.svg' },
    { name: 'Logo 03', image: 'images/logo/logo-03.svg' },
    { name: 'Logo 04', image: 'images/logo/logo-04.svg' },
    { name: 'Logo 05', image: 'images/logo/logo-05.svg' },
    { name: 'Logo 06', image: 'images/logo/logo-06.svg' },
    { name: 'Logo 07', image: 'images/logo/logo-07.svg' },
    { name: 'Logo 08', image: 'images/logo/logo-08.svg' },
    { name: 'Logo 09', image: 'images/logo/logo-09.svg' },
    { name: 'Logo 10', image: 'images/logo/logo-10.svg' },
    { name: 'Logo 11', image: 'images/logo/logo-11.svg' },
    { name: 'Logo 12', image: 'images/logo/logo-12.svg' }
  ]
};
