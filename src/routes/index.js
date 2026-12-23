/**
 * 路由装配
 */
import registerCoreRoutes from './core.js';
import registerAuthUserRoutes from './auth-users.js';
import registerListingRoutes from './listings.js';
import registerChatRoutes from './chat.js';
import registerFeedRoutes from './feeds.js';
import registerForumRoutes from './forums.js';
import registerInvestRoutes from './invest.js';
import registerTagRoutes from './tags.js';
import registerAdminRoutes from './admin.js';
import registerProviderRoutes from './providers.js';
import registerNewsRoutes from './news.js';
import registerReferralRoutes from './referral.js';
import registerFeedbackRoutes from './feedback.js';
import registerBroadcastRoutes from './broadcast.js';
import registerContestRoutes from './contest.js';
import registerStewardRoutes from './stewards.js';
import registerDramaRoutes from './dramas.js';
import registerZhejiangRoutes from './zhejiang.js';
import registerHangzhouRoutes from './hangzhou.js';
import registerHzPolicyRoutes from './hzpolicy.js';
import registerWeChatIssueRoutes from './wechat-issue.js';
import registerGeoRoutes from './geo.js';
import registerDistributionRoutes from './distribution.js';
import registerMpRoutes from './mp.js';
import registerTrainingRoutes from './training.js';
import registerSupplierRoutes from './suppliers.js';
import registerAmbassadorRoutes from './ambassador.js';
import registerKfqRoutes from './kfq.js';
import registerShortVideoProfileRoutes from './short-video-profile.js';
import registerAdsRoutes from './ads.js';
import registerFuzeyuanRoutes from './fuzeyuan.js';

export default function registerRoutes(app) {
  registerCoreRoutes(app);
  registerAuthUserRoutes(app);
  registerListingRoutes(app);
  registerChatRoutes(app);
  registerFeedRoutes(app);
  registerForumRoutes(app);
  registerInvestRoutes(app);
  registerTagRoutes(app);
  registerAdminRoutes(app);
  registerProviderRoutes(app);
  registerNewsRoutes(app);
  registerReferralRoutes(app);
  registerFeedbackRoutes(app);
  registerBroadcastRoutes(app);
  registerContestRoutes(app);
  registerStewardRoutes(app);
  registerDramaRoutes(app);
  registerZhejiangRoutes(app);
  registerHangzhouRoutes(app);
  registerHzPolicyRoutes(app);
  registerWeChatIssueRoutes(app);
  registerGeoRoutes(app);
  registerDistributionRoutes(app);
  registerTrainingRoutes(app);
  registerSupplierRoutes(app);
  registerAmbassadorRoutes(app);
  registerKfqRoutes(app);
  registerShortVideoProfileRoutes(app);
  registerMpRoutes(app);
  registerAdsRoutes(app);
  registerFuzeyuanRoutes(app);
  return app;
}