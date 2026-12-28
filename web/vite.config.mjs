import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { marcar } from '../nucleo/versao.mjs';
/** A janela construída leva junto a marca do código dela: é com isso que a FAY sabe que há versão nova. */
const marca = { name: 'marca-da-versao', async generateBundle() { this.emitFile({ type: 'asset', fileName: 'versao.json', source: JSON.stringify(await marcar('janela')) }); } };
// base relativa: a janela abre por file://
export default defineConfig({ base: './', plugins: [react(), marca], build: { outDir: 'dist', rollupOptions: { input: ['index.html', 'anel.html'].map((n) => fileURLToPath(new URL(n, import.meta.url))) }, emptyOutDir: true, modulePreload: false } });
