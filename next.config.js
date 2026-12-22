/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Only our own pages may put these in a frame, so nobody can trick a signed-in bowler into clicking through a disguise.
  headers: async () =>
    ['/build', '/account', '/avatar/:path*'].map((source) => ({
      source,
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      ],
    })),
};
module.exports = nextConfig;
