/**
 * Báo chiều cao nội dung lên cửa sổ cha RETION Agent Settings qua postMessage.
 *
 * WHY dùng ResizeObserver trên phần tử bọc nội dung thay vì `documentElement.scrollHeight`:
 * `scrollHeight` không bao giờ nhỏ hơn chiều cao viewport của iframe nên iframe sẽ chỉ giãn to
 * chứ không thu nhỏ lại được khi người dùng đóng mục hoặc bỏ chọn nhóm.
 */

/** Chuỗi nhận diện thông điệp báo chiều cao theo giao thức chính thức của RETION */
export const TOOL_CONFIG_UI_HEIGHT_MESSAGE = 'retion:tool-config-ui:height'

/** Khoảng đệm nhỏ phía dưới (px) tránh thanh cuộn dọc bị chớp sát mép */
const BOTTOM_PADDING_PX = 8

/**
 * Theo dõi chiều cao phần tử nội dung gốc và tự động gửi `postMessage` về trang cha mỗi khi thay đổi.
 * Trả về hàm dọn dẹp để gọi trong `onBeforeUnmount`.
 */
export function reportToolConfigUiHeight(root_element: HTMLElement): () => void {
  let last_reported_height = 0

  /** Đo chiều cao thực của wrapper và gửi lên trang cha nếu khác lần trước */
  function postCurrentHeight(): void {
    // Chỉ gửi khi đang thực sự chạy bên trong iframe
    if (window.parent === window) return

    const MEASURED_HEIGHT = Math.ceil(
      root_element.getBoundingClientRect().height + BOTTOM_PADDING_PX,
    )
    if (MEASURED_HEIGHT <= 0 || MEASURED_HEIGHT === last_reported_height) return

    last_reported_height = MEASURED_HEIGHT
    window.parent.postMessage(
      {
        type: TOOL_CONFIG_UI_HEIGHT_MESSAGE,
        height: MEASURED_HEIGHT,
      },
      '*',
    )
  }

  const RESIZE_OBSERVER = new ResizeObserver(() => {
    window.requestAnimationFrame(postCurrentHeight)
  })
  RESIZE_OBSERVER.observe(root_element)

  // Gửi ngay một lần khi mount xong để trang cha tắt skeleton mượt
  window.requestAnimationFrame(postCurrentHeight)

  return () => {
    RESIZE_OBSERVER.disconnect()
  }
}
