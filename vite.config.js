import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // chemins relatifs : marche sur Vercel, GitHub Pages ou en local
  plugins: [react()],
});
