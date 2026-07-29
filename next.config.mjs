const isPages = process.env.GITHUB_ACTIONS === "true";
const nextConfig = {
  output: isPages ? "export" : undefined,
  basePath: isPages ? "/cmude-rankings-2026" : "",
  assetPrefix: isPages ? "/cmude-rankings-2026/" : "",
  env: { NEXT_PUBLIC_BASE_PATH: isPages ? "/cmude-rankings-2026" : "" },
  images: { unoptimized: true },
};
export default nextConfig;