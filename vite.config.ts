import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const hasHeadGlb = fs.existsSync(path.resolve(__dirname, 'public/models/head.glb'));

export default defineConfig({
  plugins: [react()],
  define: {
    __HAS_HEAD_GLB__: JSON.stringify(hasHeadGlb),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
