import sharp from 'sharp';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      {
        name: 'mobile-beta-offline-shell',
        apply: 'build',
        generateBundle(_, output) {
          const worker = fs.readFileSync(path.resolve(import.meta.dirname, 'public/sw.js'), 'utf8');
          const backdrop = 'assets/stages/narino-night.webp';
          const artRevision = createHash('sha256')
            .update(fs.readFileSync(path.resolve(import.meta.dirname, 'public', backdrop))).digest('hex').slice(0, 12);
          const code = Object.keys(output).filter(file => /\.(?:js|css)$/.test(file)).sort();
          const fonts = Object.keys(output).filter(file => /\.woff2$/.test(file)).sort();
          const version = process.env.VITE_WASM_VERSION ??
            createHash('sha256').update(code.join('\n')).update(worker).digest('hex').slice(0, 16);
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: worker.replace("const buildVersion = '';", `const buildVersion = ${JSON.stringify(version)};`),
          });
          const wasm = process.env.VITE_WASM_VERSION ? '?v=' + encodeURIComponent(version) : '';
          this.emitFile({
            type: 'asset',
            fileName: 'pwa-shell.json',
            source: JSON.stringify({
              version,
              files: ['index.html', 'launch.html', 'manifest.json', 'app-icon-192.png', 'app-icon-512.png',
                 'apple-touch-icon.png',
                'sim/wasm_exec.js' + wasm, 'sim/sim.wasm' + wasm, ...code, ...fonts],
              optionalArt: [`${backdrop}?art=${artRevision}`],
            }),
          });
        },
        closeBundle(error) {
          if (error) return;
          // Existing installed icons may still point to launch.html. Give them
          // the same compiled app instead of making them follow a redirect.
          const dist = path.resolve(import.meta.dirname, 'dist');
          fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, 'launch.html'));
        },
      },
      {
        name: 'compact-fighter-selection-art',
        apply: 'build',
        async generateBundle() {
          const root = path.resolve(import.meta.dirname, 'public/assets/fighters');
          for (const fighter of fs.readdirSync(root)) {
            const source = path.join(root, fighter, 'selection-hd.webp');
            if (!fs.existsSync(source)) continue;
            const data = await sharp(source)
              .resize({ width: 400, height: 600, fit: 'inside', withoutEnlargement: true })
              .webp({ quality: 82 })
              .toBuffer();
            this.emitFile({ type: 'asset', fileName: `assets/fighters/${fighter}/selection-compact.webp`, source: data });
          }
        },
      },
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
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      // Keep small Unicode subsets lazy rather than embedding them in the main CSS.
      assetsInlineLimit: filePath => filePath.endsWith('.woff2') ? false : undefined,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      proxy: { "/api": { target: "http://127.0.0.1:3001", ws: true } },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
