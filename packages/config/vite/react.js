import react from '@vitejs/plugin-react';

/**
 * Shared Vite config for the three React SPAs.
 * @param {{ port?: number; name?: string; src?: string }} options
 */
export function reactConfig({ port = 5173, name = 'friend-live', src } = {}) {
  return {
    plugins: [react()],
    server: {
      port,
      host: true,
      proxy: {
        '/api': {
          target: process.env.VITE_API_URL ?? 'http://localhost:3001',
          changeOrigin: true,
        },
        '/uploads': {
          target: process.env.VITE_API_URL ?? 'http://localhost:3001',
          changeOrigin: true,
        },
        '/socket.io': {
          target: process.env.VITE_API_URL ?? 'http://localhost:3001',
          ws: true,
        },
      },
    },
    resolve: src
      ? {
          alias: { '@': src },
        }
      : {},
    define: {
      __APP_NAME__: JSON.stringify(name),
    },
  };
}
