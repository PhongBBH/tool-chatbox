import { ref } from 'vue'

/**
 * Hệ thống thông báo nhanh (toast) nội bộ chạy an toàn trong iframe.
 * WHY tự dựng thay vì dùng alert()/confirm(): sandbox iframe của RETION chặn `allow-modals`.
 */

/** Mức độ hiển thị của thông báo */
export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

/** Một mục thông báo đang hiển thị */
export interface IToastRecord {
  /** Mã duy nhất của toast */
  id: number
  /** Kiểu hiển thị màu sắc */
  variant: ToastVariant
  /** Nội dung thông báo */
  message: string
}

const DEFAULT_TOAST_DURATION_MS = 4500
let next_toast_id = 1

/** Danh sách toast hiện hành */
const toast_records = ref<IToastRecord[]>([])

/** Đẩy một thông báo mới và tự ẩn sau thời gian mặc định */
export function showToast(
  message: string,
  variant: ToastVariant = 'info',
  duration_ms = DEFAULT_TOAST_DURATION_MS,
): void {
  const TOAST_ID = next_toast_id++
  toast_records.value = [...toast_records.value, { id: TOAST_ID, variant, message }]
  window.setTimeout(() => dismissToast(TOAST_ID), duration_ms)
}

/** Đóng thủ công một thông báo theo ID */
export function dismissToast(toast_id: number): void {
  toast_records.value = toast_records.value.filter(
    toast_entry => toast_entry.id !== toast_id,
  )
}

/** Composable truy cập danh sách toast cho App.vue */
export function useToast() {
  return {
    toast_records,
    showToast,
    dismissToast,
  }
}
