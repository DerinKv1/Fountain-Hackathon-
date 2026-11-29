import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {createAssistantMiddleware} from './server/assistantMiddleware.ts';
import {createAutonomousMiddleware} from './server/autonomousMiddleware.ts';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), ['OPENAI_', 'VOLT_ASSISTANT_', 'VOLT_HTTPS_']);
  const certFile = env.VOLT_HTTPS_CERT_FILE;
  const keyFile = env.VOLT_HTTPS_KEY_FILE;
  if (Boolean(certFile) !== Boolean(keyFile)) {
    throw new Error('Set both VOLT_HTTPS_CERT_FILE and VOLT_HTTPS_KEY_FILE to enable HTTPS.');
  }
  const https = certFile && keyFile ? {cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile)} : undefined;
  const assistant = createAssistantMiddleware({
    apiKey: env.OPENAI_API_KEY?.trim(),
    model: env.VOLT_ASSISTANT_MODEL?.trim() || 'gpt-4.1-mini',
    lanCode: env.VOLT_ASSISTANT_LAN_CODE,
  });
  const autonomous = createAutonomousMiddleware({
    apiKey: env.OPENAI_API_KEY?.trim(),
    model: env.VOLT_ASSISTANT_MODEL?.trim() || 'gpt-4.1-mini',
  });
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'voltshield-assistant-api',
        configureServer(server) {
          server.middlewares.use(assistant);
          server.middlewares.use(autonomous);
        },
        configurePreviewServer(server) {
          server.middlewares.use(assistant);
          server.middlewares.use(autonomous);
        },
      },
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    preview: {https},
    server: {
      https,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
