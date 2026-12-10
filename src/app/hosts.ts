/**
 * Tập trung toàn bộ host API RETION tại một nơi duy nhất đọc `import.meta.env`.
 * WHY: theo kiến trúc chuẩn `tool-config-merchant`, dễ chuyển môi trường staging/prod
 * mà không rải biến môi trường khắp codebase.
 */

/** Cấu hình đầy đủ các host dịch vụ RETION */
export interface IRetionHosts {
  /** Host dịch vụ Chatbox chính (n4_service): đọc trang, hội thoại, nhân viên */
  N4_SERVICE: string
  /** Host dịch vụ đọc/ghi cấu hình Agent (harness_service) */
  HARNESS_SERVICE: string
  /** Host quản trị khoá bí mật Agent (harness llm) */
  HARNESS_LLM: string
  /** Host quản lý tổ chức và quyền truy cập (billing) */
  BILLING: string
  /** Host công khai gửi tin nhắn production (n7_public) */
  PUBLIC_SEND: string
  /** Tên miền thuần của PUBLIC_SEND để khai báo trong danh sách hosts của khoá bí mật */
  PUBLIC_SEND_HOSTNAME: string
}

/** Các giá trị host production mặc định đã đối chiếu từ mã nguồn RETION */
const DEFAULT_N4_SERVICE_HOST = 'https://chatbox-service-v3.botbanhang.vn'
const DEFAULT_HARNESS_SERVICE_HOST =
  'https://chatbox-harness.botbanhang.vn/v1/n4_service'
const DEFAULT_HARNESS_LLM_HOST = 'https://chatbox-harness.botbanhang.vn/v1/llm'
const DEFAULT_BILLING_HOST = 'https://chatbox-billing.botbanhang.vn'
const DEFAULT_PUBLIC_SEND_HOST = 'https://chatbox-public-v2.botbanhang.vn'

/** Chuẩn hoá bỏ dấu gạch chéo cuối URL để tránh ghép đường dẫn thành // */
function stripTrailingSlash(raw_url: string): string {
  return raw_url.replace(/\/+$/, '')
}

/** Tách hostname thuần từ URL (vd: chatbox-public-v2.botbanhang.vn) cho trường hosts của secret */
function extractHostname(raw_url: string): string {
  try {
    return new URL(raw_url).hostname
  } catch (e) {
    return 'chatbox-public-v2.botbanhang.vn'
  }
}

const PUBLIC_SEND_URL = stripTrailingSlash(
  import.meta.env.VITE_HOST_PUBLIC_SEND || DEFAULT_PUBLIC_SEND_HOST,
)

/** Danh sách host API RETION đang kích hoạt cho phiên chạy hiện tại */
export const RETION_HOSTS: IRetionHosts = {
  N4_SERVICE: stripTrailingSlash(
    import.meta.env.VITE_HOST_N4_SERVICE || DEFAULT_N4_SERVICE_HOST,
  ),
  HARNESS_SERVICE: stripTrailingSlash(
    import.meta.env.VITE_HOST_HARNESS_SERVICE || DEFAULT_HARNESS_SERVICE_HOST,
  ),
  HARNESS_LLM: stripTrailingSlash(
    import.meta.env.VITE_HOST_HARNESS_LLM || DEFAULT_HARNESS_LLM_HOST,
  ),
  BILLING: stripTrailingSlash(
    import.meta.env.VITE_HOST_BILLING || DEFAULT_BILLING_HOST,
  ),
  PUBLIC_SEND: PUBLIC_SEND_URL,
  PUBLIC_SEND_HOSTNAME: extractHostname(PUBLIC_SEND_URL),
}

/** Endpoint đầy đủ để Agent gọi gửi tin nhắn khi chạy thực tế */
export const TOOL_SEND_MESSAGE_ENDPOINT = `${RETION_HOSTS.PUBLIC_SEND}/app/send_message`
