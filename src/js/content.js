// 网站内容都集中在这个文件里：姓名、邮箱、图片路径、项目和合作公司。
// 图片放进 src/images/ 文件夹，这里写相对路径，例如 'images/portrait.jpg'。
// tunnelImages 是首屏飞过的图片，按比例分三组：竖图只进竖方块，横图只进横方块，方图只进方块。
//   首屏共 34 个方块：竖 15 个（2:3、3:4、4:5），横 10 个（4:3、5:4），方 9 个（1:1）。
//   每组建议 3–5 张，会在同组方块里轮流使用；某组空着时，这组方块保持占位色。
// 原图放进 originals/hero/，运行 npm run images 会压缩到 src/images/hero/，再把路径填到下面对应的组里。
// 改完后运行 npm run build，结果在 dist/ 文件夹。
const content = {
  name: 'Your Name',
  email: 'hello@example.com',
  introPhoto: '',
  aboutPhoto: '',
  tunnelImages: {
    // 竖图（npm run images 从 originals/hero/ 压缩生成，下同）
    portrait: [
      'images/hero/frame-1321317353.webp',
      'images/hero/group-1000005180.webp',
      'images/hero/设计获奖.webp',
      'images/hero/马代-婚纱摄影-1.webp'
    ],
    // 横图
    landscape: [
      'images/hero/1.webp',
      'images/hero/2.webp',
      'images/hero/2562.webp',
      'images/hero/3.webp',
      'images/hero/4.webp',
      'images/hero/banner.webp',
      'images/hero/frame-1321316717.webp',
      'images/hero/frame-1321316924.webp',
      'images/hero/frame-1707490937.webp',
      'images/hero/关于我们.webp'
    ],
    // 方图
    square: [
      'images/hero/30-1.webp',
      'images/hero/frame-1321317334.webp',
      'images/hero/frame-1707490936.webp'
    ]
  },
  // 下列项目为示例文案。
  projects: [
    {
      title: 'Scroll in Sequence', zh: '滚动叙事', type: 'Web motion study', art: 'orbit', image: '',
      detail: 'A scroll-driven web study that uses depth, scale, and staggered transitions to introduce content in stages. The interaction is built around a single gesture: scrolling brings the next idea into view.',
      detailZh: '一项滚动驱动的网页动效实验。通过景深、缩放与交错转场，让内容随滚动逐步出现，并用节奏组织叙事。'
    },
    {
      title: 'Motion for Interfaces', zh: '界面动效', type: 'Interaction study', art: 'signal', image: '',
      detail: 'An exploration of how interface motion can explain state changes. The study looks at timing, spatial continuity, and feedback across common actions such as opening a panel or moving between views.',
      detailZh: '探索动效如何帮助用户理解界面状态的变化。以打开面板、切换视图等交互为例，研究时序、空间连续性和反馈。'
    },
    {
      title: 'Type in Motion', zh: '动态字体', type: 'Visual experiment', art: 'type', image: '',
      detail: 'A visual study of typography in motion. Changes in spacing and pace shift the emphasis of a short composition while preserving the hierarchy of the words.',
      detailZh: '一项动态图文实验。通过改变字距与运动节奏，在保持信息层级的同时，重新分配画面中的视觉重心。'
    }
  ],
  companies: [
    { name: 'Company 01', image: '' },
    { name: 'Company 02', image: '' },
    { name: 'Company 03', image: '' },
    { name: 'Company 04', image: '' },
    { name: 'Company 05', image: '' }
  ]
};
