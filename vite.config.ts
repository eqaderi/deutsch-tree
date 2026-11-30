import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { contentPipeline } from './src/content-pipeline/vite-plugin.ts'
import { keepPacksOutOfTheSite, packsOnTheDevServer } from './src/pack-builder/vite-plugin.ts'
import { pdfjsResources } from './src/pack-loader/vite-plugin.ts'

export default defineConfig({
  // Relative, so the same build works under /deutsch-tree/ on GitHub Pages
  // and from any folder on a local server.
  base: './',
  plugins: [
    react(),
    // CONTENT_DIR lets the browser tests build the site from fixture content.
    contentPipeline(process.env.CONTENT_DIR ?? 'content'),
    // The build fails rather than put anything from private/ into the site.
    keepPacksOutOfTheSite(),
    // `pnpm dev` answers private/packs.json from the private folder as it is.
    packsOnTheDevServer(),
    // The fonts and decoders PDF.js needs to show a book's pages.
    pdfjsResources(),
    // The service worker that keeps the whole site for offline use (src/service-worker/sw.ts).
    // Only the build writes it: `pnpm dev` runs without one.
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/service-worker',
      filename: 'sw.ts',
      // The manifest is public/manifest.webmanifest; the page links it and registers the worker itself.
      manifest: false,
      injectRegister: false,
      injectManifest: {
        // A classic script, which every browser runs as a service worker.
        rollupFormat: 'iife',
        // Every file of the site, whatever its kind: page, code, fonts, content, recordings, PDF.js, icons.
        globPatterns: ['**/*'],
        // The default (2 MiB) would silently leave out the large checkpoint files of the real content.
        maximumFileSizeToCacheInBytes: 64 * 1024 * 1024,
      },
    }),
  ],
})
