import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** Serves in development what the web server of the image writes from its environment. */
function developmentFiles(): Plugin {
  return {
    name: 'escale-development-files',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url === '/config.json') {
          response.setHeader('content-type', 'application/json');
          response.end(
            JSON.stringify({
              coreUrl: process.env['ESCALE_CORE_URL'] ?? 'http://localhost:8080',
              signInUrl: process.env['ESCALE_SIGN_IN_URL'] ?? '',
              analytics: {
                driver: process.env['ESCALE_ANALYTICS_DRIVER'] ?? 'none',
                url: process.env['ESCALE_ANALYTICS_URL'] ?? '',
                websiteId: process.env['ESCALE_ANALYTICS_WEBSITE_ID'] ?? '',
              },
            }),
          );
          return;
        }
        if (request.url === '/widget/loader.js') request.url = '/widget/src/loader.ts';
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), developmentFiles()],
  server: { port: 8081, strictPort: true },
  build: {
    target: 'es2023',
    // No inline data in the styles or the scripts, which the CSP would refuse
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        customer: file('index.html'),
        admin: file('admin/index.html'),
        widget: file('widget/index.html'),
        loader: file('widget/src/loader.ts'),
      },
      output: {
        // The address of the loader is in the pages of the host apps: it never changes
        entryFileNames: ({ name }) =>
          name === 'loader' ? 'widget/loader.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
