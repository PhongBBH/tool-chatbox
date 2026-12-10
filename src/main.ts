import './styles/main.css'
import { createApp } from 'vue'
import App from '@/App.vue'
import { initSession } from '@/app/session'
import { buildAppRouter } from '@/router'

/**
 * Điểm khởi động ứng dụng Config UI.
 * WHY gọi `initSession()` TRƯỚC `buildAppRouter()`:
 * `createWebHistory()` chụp `window.location` ngay lúc tạo; cần đọc và gỡ `access_token`
 * khỏi thanh địa chỉ trước để token không nằm lại trong lịch sử điều hướng.
 */
initSession()

const APP_ROUTER = buildAppRouter()
createApp(App).use(APP_ROUTER).mount('#app')
