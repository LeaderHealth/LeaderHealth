const publicAffiliatePaths = new Set([
  "/affiliates/privacy",
  "/affiliates/terms",
  "/affiliates/activate",
  "/affiliates/apply",
  "/affiliates/reset",
  "/admin/affiliates/activate",
  "/admin/affiliates/reset",
]);

const signInPaths = new Set(["/affiliates", "/admin/affiliates"]);

export function isAffiliateDashboard(pathname: string) {
  if (publicAffiliatePaths.has(pathname) || signInPaths.has(pathname)) return false;
  return pathname.startsWith("/affiliates/") || pathname.startsWith("/admin/affiliates/");
}

export function hidesSiteChrome(pathname: string) {
  return signInPaths.has(pathname) || isAffiliateDashboard(pathname);
}
