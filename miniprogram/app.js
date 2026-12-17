// 小鱼来了 · 卢云电子名片小程序
//
// 设计取舍：
//   名片页做成原生页面（不是套 web-view），打开就是名片、拨号/复制邮箱都是原生能力，
//   点「打开小鱼来了」再进 web-view 看网站全部功能。
//   纯 web-view 壳子审核时容易被判「无实际功能」，而且每次打开都要等网页加载。
App({
  globalData: {
    siteOrigin: 'https://xiaoyulaile.icu',
    tel: '15606768989',
    email: 'service@xiaoyulaile.icu',
  },
  onLaunch() {},
});
