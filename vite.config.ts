import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

/**
 * Cấu hình Vite cho ứng dụng Config UI (iframe) của tool chatbox.
 * WHY bật dedupe vue & vue-router: sẵn sàng nếu sau này gắn thêm gói nội bộ RETION qua link:.
 */
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['vue', 'vue-router'],
  },
  server: {
    port: 5179,
    host: true,
  },
})
