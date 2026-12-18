import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({ plugins: [react(), VitePWA({ registerType: 'autoUpdate', includeAssets: ['icon-192.png'], manifest: { name: 'DayFlow Task Tracker', short_name: 'DayFlow', description: 'Your daily tasks, reminders and progress in one place.', theme_color: '#10131d', background_color: '#10131d', display: 'standalone', orientation: 'portrait', start_url: '/', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] } })] });
