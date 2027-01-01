import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://logyxcode.dev';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin/',
          '/workspace/',
          '/share/',
          '/profile/',
          '/playground/',
          '/video-studio/',
        ],
      },
      {
        userAgent: ['GPTBot', 'ClaudeBot'],
        allow: [
          '/',
          '/docs',
          '/docs/desktop',
          '/docs/plugins',
          '/docs/mcp',
          '/features',
          '/download',
          '/changelog',
          '/canvas-playground',
          '/llms.txt',
        ],
        disallow: [
          '/admin/',
          '/workspace/',
          '/share/',
          '/profile/',
          '/playground/',
          '/video-studio/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
