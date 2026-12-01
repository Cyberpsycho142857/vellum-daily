import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig(({ command }) => ({
  ...(command === 'serve' ? { root: 'src/client' } : {}),
  plugins: [
    react(),
    tailwind(),
    ...(command === 'build'
      ? [
          devvit({
            client: {
              build: {
                sourcemap: false,
              },
            },
          }),
        ]
      : []),
  ],
  resolve: {
    preserveSymlinks: true,
  },
}));
