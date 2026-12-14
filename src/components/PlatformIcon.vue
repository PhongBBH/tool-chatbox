<script setup lang="ts">
/**
 * Biểu tượng SVG vector gọn nhẹ cho từng nền tảng chat được hỗ trợ trên RETION.
 * WHY tách thành component thuần hiển thị: tái sử dụng ở cả badge nền tảng lẫn góc avatar trang.
 */
defineProps<{
  /** Mã loại nền tảng từ RETION (ZALO_PERSONAL, ZALO_OA, FB_MESS, CHATWORK...) */
  platform?: string
  /** Kích thước hiển thị theo lớp Tailwind */
  size_class?: string
}>()
</script>

<template>
  <!-- Zalo Cá nhân / Zalo OA -->
  <svg
    v-if="platform === 'ZALO_PERSONAL' || platform === 'ZALO_OA'"
    :class="size_class || 'h-3.5 w-3.5'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect
      width="24"
      height="24"
      rx="6"
      :fill="platform === 'ZALO_OA' ? '#0068FF' : '#0284C7'"
    />
    <path
      d="M6.75 7.75H17.25L7.25 16.25H17.25"
      stroke="#FFFFFF"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>

  <!-- Facebook Messenger -->
  <svg
    v-else-if="platform === 'FB_MESS'"
    :class="size_class || 'h-3.5 w-3.5'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="11" fill="#0084FF" />
    <path
      d="M6.8 14.3L10.3 9.7L12.9 12.1L17.2 9.7L13.7 14.3L11.1 11.9L6.8 14.3Z"
      fill="#FFFFFF"
    />
  </svg>

  <!-- Instagram -->
  <svg
    v-else-if="platform === 'FB_INSTAGRAM'"
    :class="size_class || 'h-3.5 w-3.5'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect width="24" height="24" rx="6" fill="#E1306C" />
    <rect
      x="5.5"
      y="5.5"
      width="13"
      height="13"
      rx="4"
      stroke="#FFFFFF"
      stroke-width="1.8"
    />
    <circle cx="12" cy="12" r="3.1" stroke="#FFFFFF" stroke-width="1.8" />
    <circle cx="16.1" cy="7.9" r="1" fill="#FFFFFF" />
  </svg>

  <!-- Chatwork -->
  <svg
    v-else-if="platform === 'CHATWORK'"
    :class="size_class || 'h-3.5 w-3.5'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect width="24" height="24" rx="6" fill="#E11D48" />
    <circle cx="9.2" cy="9.2" r="2.2" fill="#FFFFFF" />
    <circle cx="15.2" cy="9.2" r="1.6" fill="#FECDD3" />
    <circle cx="9.2" cy="15.2" r="1.6" fill="#FECDD3" />
    <circle cx="15.2" cy="15.2" r="2.2" fill="#FFFFFF" />
  </svg>

  <!-- TikTok -->
  <svg
    v-else-if="platform === 'TIKTOK'"
    :class="size_class || 'h-3.5 w-3.5'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect width="24" height="24" rx="6" fill="#0F172A" />
    <path
      d="M14.5 6.5V14.1C14.5 15.8 13.1 17.2 11.4 17.2C9.7 17.2 8.3 15.8 8.3 14.1C8.3 12.4 9.7 11 11.4 11V12.8C10.7 12.8 10.1 13.4 10.1 14.1C10.1 14.8 10.7 15.4 11.4 15.4C12.1 15.4 12.7 14.8 12.7 14.1V6.5H14.5C14.8 8.1 16 9.3 17.6 9.6V11.4C16.3 11.3 15.2 10.7 14.5 9.8"
      fill="#FFFFFF"
    />
  </svg>

  <!-- Nền tảng mặc định -->
  <svg
    v-else
    :class="size_class || 'h-3.5 w-3.5'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect width="24" height="24" rx="6" fill="#64748B" />
    <path
      d="M7 9.5H17M7 13.5H13.5"
      stroke="#FFFFFF"
      stroke-width="2"
      stroke-linecap="round"
    />
  </svg>
</template>
