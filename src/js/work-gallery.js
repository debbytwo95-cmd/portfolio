// 构建时从作品图片目录生成标题和离线图片数据。
(() => {
  const items = /* BUILD:WORK_ITEMS */ [];
  const config = {
    cardWidth: 560, cardHeight: 357, gap: 16, curvature: 53, corner: 16,
    momentum: 60, smoothing: 14, dragSpeed: 100, wheelSpeed: 100,
    autoIntro: false, autoScroll: true, speed: 60, direction: 'right', clickOpen: true, pauseOnHover: true,
    introDuration: 42, introRing: 190, introCard: 120,
  };
  const root = document.querySelector('#work-gallery');
  const dialog = document.querySelector('#work-detail');
  const title = dialog.querySelector('#work-detail-title');
  const image = dialog.querySelector('img');
  const gallery = window.LibraryArcFlow.mount(root, config, items);

  root.addEventListener('arc-flow-activate', (event) => {
    event.preventDefault();
    if (dialog.open) return;
    const { src, alt } = event.detail;
    title.textContent = alt;
    image.alt = alt;
    image.src = src;
    gallery.settle();
    dialog.showModal();
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    root.focus({ preventScroll: true });
    gallery.resume();
  });
})();
