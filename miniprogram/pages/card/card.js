const app = getApp();

Page({
  data: {
    tel: '',
    email: '',
  },

  onLoad() {
    this.setData({
      tel: app.globalData.tel,
      email: app.globalData.email,
    });
  },

  call() {
    wx.makePhoneCall({ phoneNumber: this.data.tel });
  },

  copyEmail() {
    wx.setClipboardData({ data: this.data.email });
  },

  openSite() {
    wx.navigateTo({ url: '/pages/web/web' });
  },

  // 微信右上角「···」转发 / 分享给朋友时，发出去的是小程序卡片
  onShareAppMessage() {
    return {
      title: '卢云 · 小鱼来了｜创始人兼 CEO',
      path: '/pages/card/card',
      imageUrl: '/images/share-cover.png',
    };
  },

  onShareTimeline() {
    return {
      title: '卢云 · 小鱼来了｜创始人兼 CEO',
      imageUrl: '/images/share-cover.png',
    };
  },
});
