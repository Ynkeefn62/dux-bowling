/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Only our own pages may put these in a frame, so nobody can trick a signed-in bowler into clicking through a disguise.
  headers: async () => [
    ...['/build', '/account', '/avatar/:path*'].map((source) => ({
      source,
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
      ],
    })),
    // The game reads the phone's rotation sensor when someone chooses to swing it.
    ...['/play', '/tv'].map((source) => ({
      source,
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'accelerometer=(self), gyroscope=(self), camera=(), microphone=(), geolocation=()' },
      ],
    })),
    // The builder can use the camera, so the browser itself makes sure it can't talk to any site but this one.
    {
      source: '/avatar/creator.html',
      headers: [{
        key: 'Content-Security-Policy',
        value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      }],
    },
  ],
};
module.exports = nextConfig;
