import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: '/',
    build: {
      target: 'es2020',
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const builtAssetsDir = path.resolve(distDir, 'assets');
          const prebuiltDir = path.resolve(import.meta.dirname, 'prebuilt');
          const distHtmlPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(builtAssetsDir)) {
            const files = fs.readdirSync(builtAssetsDir);
            const jsFile = files.find((f) => f.startsWith('index-') && f.endsWith('.js'));
            const cssFile = files.find((f) => f.startsWith('index-') && f.endsWith('.css'));
            fs.mkdirSync(prebuiltDir, { recursive: true });
            if (jsFile) {
              fs.copyFileSync(path.join(builtAssetsDir, jsFile), path.join(builtAssetsDir, 'maarif-app.js'));
              fs.copyFileSync(path.join(builtAssetsDir, jsFile), path.join(prebuiltDir, 'maarif-app.js'));
            }
            if (cssFile) {
              fs.copyFileSync(path.join(builtAssetsDir, cssFile), path.join(builtAssetsDir, 'maarif-app.css'));
              fs.copyFileSync(path.join(builtAssetsDir, cssFile), path.join(prebuiltDir, 'maarif-app.css'));
            }
            if (jsFile && cssFile && fs.existsSync(distHtmlPath)) {
              let html = fs.readFileSync(distHtmlPath, 'utf8');
              const cssContent = fs.readFileSync(path.join(builtAssetsDir, cssFile), 'utf8').replace(/<\/style/gi, '\\3C/style');
              const jsContent = fs
                .readFileSync(path.join(builtAssetsDir, jsFile), 'utf8')
                .replace(/<\/script/gi, '\\x3C/script')
                .replace(/<\/head/gi, '\\x3C/head');

              html = html.replace(/<link[^>]*href="\/assets\/index-[^"]+\.css"[^>]*>/gi, '');
              html = html.replace(/<script[^>]*src="\/assets\/index-[^"]+\.js"[^>]*><\/script>/gi, '');
              html = html.replace('</head>', () => `<script>window.__IS_INLINE_BUNDLE__=true;</script><style>${cssContent}</style></head>`);
              html = html.replace('</body>', () => `<script type="module">${jsContent}</script></body>`);
              fs.writeFileSync(distHtmlPath, html, 'utf8');
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
