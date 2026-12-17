// 内嵌小鱼来了网站（web-view）
//
// 只允许加载 https://xiaoyulaile.icu 下的地址：
// web-view 的 src 若被外部参数改成任意网址，等于给小程序开了个任意网页入口，
// 审核也过不了。所以拿到参数后先校验前缀。
const SITE = 'https://xiaoyulaile.icu';

Page({
  data: {
    url: `${SITE}/`,
  },

  onLoad(options) {
    let url = `${SITE}/`;
    if (options && options.u) {
      try {
        const decoded = decodeURIComponent(options.u);
        if (decoded.indexOf(SITE) === 0) url = decoded;
      } catch (e) {
        // 参数坏了就用默认首页，不报错
      }
    }
    this.setData({ url });
  },

  onShareAppMessage() {
    return {
      title: '卢云 · 小鱼来了｜创始人兼 CEO',
      path: '/pages/card/card',
      imageUrl: '/images/share-cover.png',
    };
  },
});
