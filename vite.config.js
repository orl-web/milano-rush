import { defineConfig } from 'vite';

export default defineConfig({
  // percorsi relativi: il gioco funziona sia in locale sia su GitHub Pages (/milano-rush/)
  base: './',
  server: {
    // raggiungibile anche dal telefono sulla stessa rete Wi-Fi
    host: true,
  },
  preview: { host: true },
});
