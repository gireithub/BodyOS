import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function readAppVersion(): string {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
    ) as { version?: string };
    return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function readGitShortCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

const appVersion = readAppVersion();
const appCommit = readGitShortCommit();
const buildTime = new Date().toISOString();
const buildId = appCommit ? `${appVersion}+${appCommit}` : `${appVersion}+${buildTime}`;
const versionManifestJson = `${JSON.stringify(
  {
    version: appVersion,
    commit: appCommit,
    buildTime,
    buildId,
  },
  null,
  2,
)}\n`;

function bodyosVersionManifestPlugin(): Plugin {
  return {
    name: 'bodyos-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: versionManifestJson,
      });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname.endsWith('/version.json')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(versionManifestJson);
          return;
        }
        next();
      });
    },
  };
}

function readDevGitHubConfig(command: string, mode: string) {
  if (command !== 'serve' || mode === 'test' || Boolean(process.env.VITEST)) {
    return null;
  }
  const env = loadEnv(mode, process.cwd(), 'BODYOS_DEV_');
  const owner = (env.BODYOS_DEV_GITHUB_OWNER ?? '').trim();
  const repo = (env.BODYOS_DEV_GITHUB_REPO ?? '').trim();
  const branch = (env.BODYOS_DEV_GITHUB_BRANCH ?? 'main').trim() || 'main';
  const token = (env.BODYOS_DEV_GITHUB_TOKEN ?? '').trim();
  if (!owner || !repo || !token) return null;
  return { owner, repo, branch, token, enabled: true };
}

export default defineConfig(({ command, mode }) => {
  const devGitHubConfig = readDevGitHubConfig(command, mode);
  return {
    base: process.env.VITE_BASE ?? './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
            if (id.includes('dexie')) return 'vendor-db';
            if (id.includes('zod')) return 'vendor-zod';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('zustand')) return 'vendor-state';
            return 'vendor';
          }
          if (id.includes('/src/catalog/')) return 'catalog';
          return undefined;
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_COMMIT__: JSON.stringify(appCommit),
    __APP_BUILD_TIME__: JSON.stringify(buildTime),
    __APP_BUILD_ID__: JSON.stringify(buildId),
    __DEV_GITHUB_CONFIG__: JSON.stringify(devGitHubConfig),
  },
  plugins: [
    react(),
    tailwindcss(),
    bodyosVersionManifestPlugin(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'BodyOS 身体管理',
        short_name: 'BodyOS',
        description: '个人力量训练、热身拉伸与模块化康复离线陪练 PWA',
        lang: 'zh-CN',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#050608',
        theme_color: '#050608',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,m4a}'],
        // includeAssets 与 manifest.icons 会由 vite-plugin-pwa 自动注入 precache，排除以避免在 sw.js 重复登记
        globIgnores: [
          'exercises/**',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
        ],
        runtimeCaching: [
          {
            urlPattern: /\/version\.json(?:\?.*)?$/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/api\.github\.com\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => /\/exercises\/.+\.(?:jpg|jpeg|png|webp)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'bodyos-exercise-images',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  };
});
