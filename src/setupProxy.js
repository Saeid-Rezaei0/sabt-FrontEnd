/**
 * فقط محیط توسعه (npm start): درخواست‌های /api و /health از همان آدرس فرانت به بک‌اند فرستاده می‌شوند.
 * چون مرورگر با «همان مبدأ» صحبت می‌کند، CORS و preflight اصلاً پیش نمی‌آید و
 * فرانت روی هر پورتی (۳۰۰۰، ۳۰۰۲، …) بدون خطای اتصال کار می‌کند.
 * مقصد: REACT_APP_API_BASE_URL در frontEnd/.env (پیش‌فرض http://localhost:4006)
 */
const { createProxyMiddleware } = require("http-proxy-middleware");

module.exports = function setupProxy(app) {
  const target = (process.env.REACT_APP_API_BASE_URL || "http://localhost:4006").replace(/\/+$/, "");
  const proxy = createProxyMiddleware({ target, changeOrigin: true, logLevel: "warn" });
  app.use((req, res, next) => (req.url.startsWith("/api/") || req.url === "/api" || req.url.startsWith("/health") ? proxy(req, res, next) : next()));
};
