import { createRouter, createWebHistory } from 'vue-router'
import NotFoundView from '@/views/NotFoundView.vue'
import SendOrgMessageView from '@/views/SendOrgMessageView.vue'

/**
 * Định tuyến ứng dụng Config UI cho các công cụ thuộc nhóm Chatbox.
 * WHY tách theo route (`/send-org-message`): dễ mở rộng thêm màn cấu hình cho các tool chatbox khác sau này.
 */
export function buildAppRouter() {
  return createRouter({
    history: createWebHistory(),
    routes: [
      {
        path: '/',
        redirect: '/send-org-message',
      },
      {
        path: '/send-org-message',
        name: 'send-org-message',
        component: SendOrgMessageView,
      },
      {
        path: '/:pathMatch(.*)*',
        name: 'not-found',
        component: NotFoundView,
      },
    ],
  })
}
