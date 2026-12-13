/**
 * Báo chiều cao nội dung lên cửa sổ cha RETION Agent Settings qua postMessage.
 *
 * WHY dùng ResizeObserver trên phần tử bọc nội dung thay vì `documentElement.scrollHeight`:
 * `scrollHeight` không bao giờ nhỏ hơn chiều cao viewport của iframe nên iframe sẽ chỉ giãn to
 * chứ không thu nhỏ lại được khi người dùng đóng mục hoặc bỏ chọn nhóm.
 */

/** Chuỗi nhận diện thông điệp báo chiều cao theo giao thức chính thức của RETION */
export const TOOL_CONFIG_UI_HEIGHT_MESSAGE = 'retion:tool-config-ui:height'

/**
 * Chuỗi nhận diện thông điệp báo cho trang cha RETION biết iframe vừa cập nhật
 * `ai_agent_workflow_configs` xuống DB để trang cha nạp lại state mới nhất, tránh ghi đè bản cũ trong RAM.
 */
export const TOOL_CONFIG_UI_SAVED_MESSAGE = 'retion:tool-config-ui:saved'

/** Dữ liệu gửi kèm khi báo trang cha RETION nạp lại cấu hình agent */
export interface IToolConfigSavedPayload {
  /** ID trợ lý ảo vừa được lưu */
  agent_id: string
  /** Tên workflow chứa công cụ vừa lưu */
  workflow_name: string
  /** Tên công cụ vừa lưu */
  tool_name: string
}

/**
 * Gửi tín hiệu `postMessage` lên cửa sổ cha (`setting-agent`) ngay sau khi iframe ghi
 * `ai_agent_workflow_configs` thành công để trang cha đồng bộ lại state mới từ DB.
 */
export function notifyParentToolConfigSaved(
  payload: IToolConfigSavedPayload,
): void {
  if (window.parent === window) return
  window.parent.postMessage(
    {
      type: TOOL_CONFIG_UI_SAVED_MESSAGE,
      agent_id: payload.agent_id,
      workflow_name: payload.workflow_name,
      tool_name: payload.tool_name,
    },
    '*',
  )
}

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
