/** @type {import('next').NextConfig} */
const nextConfig = {
  // Files a route reads from public/ at run time, where file tracing does not follow the path by itself.
  // Without its line here a route finds the file on a laptop and not on the server.
  outputFileTracingIncludes: {
    '/api/mcp': ['./public/skills/**/*.md'],
    '/api/v1/actions/[name]': ['./public/skills/**/*.md'],
    '/api/booask': ['./public/skills/SKILL.md', './public/skills/references/security.md'],
    '/booa/gallery/[id]/opengraph-image': ['./public/booalogo-dark.svg'],
    '/agent-cards/[chain]/[contract]/[tokenId]/opengraph-image': ['./public/fonts/DepartureMono-Regular.woff', './public/fonts/BarlowCondensed-ExtraBold.ttf', './public/fonts/BarlowCondensed-ExtraBoldItalic.ttf'],
    '/agent-cards/[chain]/[contract]/[tokenId]/card.png': ['./public/fonts/DepartureMono-Regular.woff', './public/fonts/BarlowCondensed-ExtraBold.ttf', './public/fonts/BarlowCondensed-ExtraBoldItalic.ttf'],
  },
  images: {
    // No remote images, and only these local folders: anything else the optimizer
    // can be pointed at (an /api route that proxies outside art, say) is billed work.
    localPatterns: [
      { pathname: '/opensea.png', search: '' },
      { pathname: '/chains/**', search: '' },
      { pathname: '/studio/**', search: '' },
    ],
    qualities: [75],
    minimumCacheTTL: 2678400,
  },
  webpack: (config) => {
    // MetaMask SDK requires @react-native-async-storage which doesn't exist in web context
    config.resolve.fallback = {
      ...config.resolve.fallback,
      '@react-native-async-storage/async-storage': false,
    };
    return config;
  },
  async redirects() {
    return [
      // Collection mint closed; the route was renamed to /booa/gallery.
      // Keep this 301 so external links / bookmarks still resolve.
      { source: '/booa/mint', destination: '/booa/gallery', permanent: true },
      { source: '/mint', destination: '/booa/gallery', permanent: true },
      { source: '/waitlist', destination: '/booa', permanent: true },
      { source: '/booa/about', destination: '/docs/what-is-booa', permanent: true },
      { source: '/blog/your-agent-your-rules', destination: '/blog', permanent: true },
      { source: '/blog/activate-your-agent', destination: '/blog', permanent: true },
      { source: '/blog/booa-api', destination: '/blog', permanent: true },
      { source: '/studio/my-agents', destination: '/studio/my-booas', permanent: true },
      { source: '/studio/agent-sound', destination: '/studio', permanent: false },
      { source: '/studio/agent-layers', destination: '/studio', permanent: false },
      { source: '/studio/pixel-forge', destination: '/studio', permanent: false },
      { source: '/studio/spriteworks', destination: '/studio', permanent: false },
      // The defense spec became the skill's security rules.
      { source: '/agent-defense.md', destination: '/skills/references/security.md', permanent: false },
      // Docs pages for runtimes we no longer document: send old links to what replaced them.
      { source: '/docs/:slug(hermes|agent-console|openclaw|other-frameworks|installing-skills)', destination: '/docs/connectors', permanent: false },
      { source: '/docs/agent-files-api', destination: '/docs/api-overview', permanent: false },
      { source: '/docs/:slug(moltbook|x402)', destination: '/docs', permanent: false },
      // Ident Cards became Agent Cards; a BOOA's old card address goes to its new one.
      // Bridge was renamed AgentBind. Agents still hand out /bridge?link=… links; the query rides along.
      { source: '/bridge', destination: '/agentbind', permanent: true },
      { source: '/agents', destination: '/agent-cards', permanent: true },
      { source: '/agent/:chain(ethereum|shape|shape-sepolia)/:id(\\d{1,4})', destination: `/agent-cards/mainnet/${(process.env.NEXT_PUBLIC_BOOA_ETH_ADDRESS || '0xbc48fD45aAaf6549293056606397D351a100b222').toLowerCase()}/:id`, permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://va.vercel-scripts.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https: wss:",
              "frame-src 'self' https:",
              "object-src 'none'",
              "base-uri 'self'",
            ].join('; '),
          },
        ],
      },
      // Someone else's SVG, read from the chain: opened on its own it may run nothing.
      // The last header with the same key wins, so this one replaces the site policy above.
      {
        source: '/api/nft-image',
        headers: [
          { key: 'Content-Security-Policy', value: "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox" },
        ],
      },
    ];
  },
}

module.exports = nextConfig
