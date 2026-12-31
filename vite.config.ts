import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ mode }) => {
  const root = __dirname;
  const apt = path.join(root, 'index.html');
  const redevelopment = path.join(root, 'apps/redevelopment/index.html');
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      manifest: true,
      outDir: mode === 'apt' || mode === 'redevelopment' ? `dist/${mode}` : 'dist',
      rollupOptions: {
        input: mode === 'apt' ? apt : mode === 'redevelopment' ? redevelopment : { apt, redevelopment },
        output: {
          // Vendor code changes far less often than app code; separate chunks keep it cached
          // (fingerprinted /assets are cached for a year) across app-only deploys.
          manualChunks(id: string) {
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
            if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) return 'vendor-icons';
          },
        },
      },
    },
    server: {
      // DISABLE_HMR=true turns off HMR and file watching (useful when an agent edits files).
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
