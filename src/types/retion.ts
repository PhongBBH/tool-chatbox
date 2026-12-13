/**
 * Khai báo toàn bộ kiểu dữ liệu giao tiếp với backend RETION và cấu hình tool Agent v3.
 * WHY tách riêng: tránh dùng kiểu lỏng `any` và bảo đảm khớp chính xác contract API RETION.
 */

/** Ngôn ngữ giao diện được hỗ trợ */
export type SupportedLocale = 'vi' | 'en'

/** Khung thông tin phiên làm việc nhận từ URL iframe RETION */
export interface ISessionState {
  /** JWT đăng nhập của người dùng (lưu ở sessionStorage, không lưu localStorage) */
  access_token: string
  /** Ngôn ngữ hiển thị của trang cha */
  locale: SupportedLocale
  /** ID trang (fanpage/kênh) đang mở ở màn hình cài đặt */
  page_id: string
  /** ID trợ lý ảo (agent) đang cấu hình */
  agent_id: string
  /** Chế độ xem trước bằng dữ liệu mẫu khi chạy local (?demo=1) */
  is_demo_mode: boolean
}

/** Thông tin ngữ cảnh tool trong iframe RETION */
export interface IToolConfigUiFrame {
  /** Tên gốc của tool chưa ghép tiền tố workflow (vd: send_org_msg) */
  tool_name: string
  /** Tên workflow chứa tool (vd: org_notify) */
  workflow_name: string
  /** Bật chế độ nhà phát triển khi trang cha truyền dev_mode=1 */
  dev_mode: boolean
}

/** Thông tin tóm tắt tổ chức trả về từ /app/organization/read_org */
export interface IOrgInfo {
  /** ID tổ chức */
  org_id: string
  /** Thông tin hiển thị tổ chức */
  org_info?: {
    /** Tên tổ chức */
    org_name?: string
    /** Ảnh đại diện tổ chức */
    org_avatar?: string
  }
  /** Quyền thành viên hiện tại trong tổ chức */
  current_ms?: {
    /** Vai trò: ADMIN hoặc STAFF */
    ms_role?: string
  }
  /** Thông tin nhạy cảm (chỉ có khi user là ADMIN của tổ chức) */
  org_private?: {
    /** Khóa bí mật tổ chức dùng dự phòng khi page chưa có update_token */
    org_secret_key?: string
  }
}

/** Kết quả ánh xạ trang - tổ chức từ /app/organization/read_link_org */
export interface ILinkOrgResult {
  /** Ánh xạ fb_page_id -> org_id */
  map_page_org: Record<string, string>
  /** Ánh xạ org_id -> { fb_page_id: 1 } */
  map_org_page: Record<string, Record<string, number>>
  /** Ánh xạ org_id -> IOrgInfo */
  map_org_info: Record<string, IOrgInfo>
}

/** Thông tin tóm tắt 1 trang trong tổ chức */
export interface IPageSummary {
  /** ID trang trên nền tảng gốc (được dùng làm page_id chính trong RETION) */
  fb_page_id: string
  /** Tên hiển thị của trang */
  name?: string
  /** Tên bí danh trang */
  alias?: string
  /** Loại nền tảng: ZALO_PERSONAL, FB_MESS, ZALO_OA, CHATWORK, TIKTOK... */
  type?: string
  /** Ảnh đại diện trang */
  avatar?: string
  /** Cờ mất kết nối trang */
  is_disconnected?: boolean
  /** ID tổ chức sở hữu (được gắn thêm sau khi gọi read_link_org) */
  org_id?: string
}

/** Thông tin nhân viên thuộc một trang */
export interface IStaffRecord {
  /** ID người dùng RETION — giá trị truyền vào trường staff_id khi gửi tin */
  user_id: string
  /** ID nhân viên trên nền tảng Facebook (nếu có) */
  fb_staff_id?: string
  /** Tên hiển thị của nhân viên */
  name?: string
  /** Vai trò trên trang */
  role?: string
  /** Trạng thái hoạt động */
  is_active?: boolean
}

/** Chi tiết trang và danh sách nhân viên từ /app/page/get_pages_details */
export interface IPageDetailEntry {
  /** Thông tin cơ bản của trang */
  page?: IPageSummary
  /** Danh sách nhân viên dạng bản đồ key = user_id */
  staff_list?: Record<string, IStaffRecord>
}

/** Bản ghi hội thoại hoặc nhóm chat từ /app/conversation/read_conversation */
export interface IConversationRecord {
  /** ID trang chứa hội thoại */
  fb_page_id: string
  /** ID hội thoại / nhóm chat (truyền vào client_id) */
  fb_client_id: string
  /** Tên hiển thị khách hàng hoặc tên nhóm */
  client_name?: string
  /** Tên gốc khách hàng hoặc tên nhóm */
  client_origin_name?: string
  /** Ảnh đại diện */
  client_avatar?: string
  /** Cờ xác định đây là nhóm chat (bắt buộc với Zalo cá nhân) */
  is_group?: boolean
  /** Nền tảng hội thoại */
  platform_type?: string
  /** Nội dung tin nhắn gần nhất */
  last_message?: string
  /** Thời điểm tin nhắn gần nhất (ms) */
  last_message_time?: number
}

/** Cấu trúc kết quả đọc danh sách hội thoại */
export interface IReadConversationResult {
  /** Bản đồ hội thoại key = `${page_id}_${client_id}` */
  conversation?: Record<string, IConversationRecord>
  /** Danh sách hội thoại dạng mảng (tuỳ phiên bản endpoint) */
  result?: IConversationRecord[]
  /** Tổng số hội thoại khớp bộ lọc */
  count?: number
}

/** Metadata khoá bí mật trả về từ /app/harness_secret/list */
export interface IHarnessSecretMeta {
  /** Tên khoá bí mật */
  name: string
  /** Danh sách tên miền được phép nhận khoá */
  hosts: string[]
  /** ID người cập nhật gần nhất */
  updated_by_user_id?: string
  /** Mốc thời gian cập nhật gần nhất */
  updated_at?: string | number
}

/** Cấu hình HTTP request của 1 tool trong Agent v3 */
export interface IToolRequestConfig {
  /** Phương thức HTTP */
  method?: string
  /** URL đích */
  url?: string
  /** Header đính kèm request */
  headers?: Record<string, string>
  /** Query string đính kèm request */
  query?: Record<string, unknown>
  /** Body gửi lên API */
  body?: Record<string, unknown>
  /** Thời gian chờ tối đa (ms) theo chuẩn IToolHttpRequest của RETION */
  timeout?: number
  /** Bắt buộc phản hồi 2xx phải có body để tránh coi 2xx rỗng là đã gửi thành công */
  require_body?: boolean
  /** Mã lỗi trả về cho model khi gọi API thất bại */
  error_code?: string
  /** Gợi ý cho model dừng gọi lặp và trả lời an toàn khi gửi tin thất bại */
  error_hint?: string
}

/** Cấu hình 1 tool trong `ai_agent_workflow_configs[].tools` */
export interface IToolConfig {
  /** Tên định danh ngắn của tool */
  name: string
  /** Trạng thái bật/tắt tool */
  is_active?: boolean
  /** Loại hành động: read hoặc write */
  kind?: string
  /** Tên hiển thị trên UI */
  title?: string
  /** Mô tả ngắn trên UI */
  summary?: string
  /** Tên icon trong danh sách hợp lệ */
  icon?: string
  /** Mô tả chi tiết dành cho model LLM */
  description?: string
  /** JSON Schema tham số model cần sinh */
  params?: Record<string, unknown>
  /** Ràng buộc tham số bắt buộc trước khi gọi HTTP */
  require_args?: {
    names: string[]
    error_code?: string
    hint?: string
  }
  /** Giá trị mặc định cho args */
  defaults?: Record<string, unknown>
  /** Cấu hình HTTP request */
  request?: IToolRequestConfig
  /** URL giao diện cấu hình iframe */
  config_ui_url?: string
  /** Các trường bổ sung khác của RETION được giữ nguyên khi ghi đè */
  [key: string]: unknown
}

/** Cấu hình 1 workflow trong `ai_agent_workflow_configs` */
export interface IWorkflowConfig {
  /** Tên định danh workflow */
  name: string
  /** Tiêu đề workflow */
  title?: string
  /** Trạng thái bật/tắt */
  is_active?: boolean
  /** Danh sách tool trong workflow */
  tools?: IToolConfig[]
  /** Các trường khác giữ nguyên khi lưu */
  [key: string]: unknown
}

/** Dữ liệu cài đặt trang / trợ lý ảo từ /app/page/read_page_setting */
export interface IPageSetting {
  /** ID trang hoặc agent */
  fb_page_id?: string
  /** Tên trang hoặc agent */
  name?: string
  /** Loại nền tảng */
  type?: string
  /** Token riêng của trang dùng để xác thực API gửi tin n7_public */
  update_token?: string
  /** Danh sách cấu hình workflow của trợ lý ảo v3 */
  ai_agent_workflow_configs?: IWorkflowConfig[]
  /** Các trường cấu hình khác của trang */
  [key: string]: unknown
}

/** Một đích nhận (nhóm chat hoặc hội thoại 1-1) được người dùng chọn */
export interface ITargetDestination {
  /** ID hội thoại / nhóm chat (client_id) */
  client_id: string
  /** Tên hiển thị của nhóm / hội thoại */
  label: string
  /** Có phải nhóm chat hay không */
  is_group: boolean
  /** Quy tắc / tình huống để AI biết khi nào gửi vào nhóm này (dùng khi chọn >= 2 đích) */
  purpose: string
  /** Tin nhắn gần nhất để người dùng dễ nhận diện */
  last_message?: string
}

/** Kết quả gọi API gửi tin nhắn thử nghiệm */
export interface ITestSendResult {
  /** Cờ thành công */
  is_ok: boolean
  /** Mã trạng thái HTTP */
  http_status: number
  /** ID tin nhắn trả về nếu thành công */
  message_id?: string
  /** ID người/nhóm nhận trả về */
  recipient_id?: string
  /** Thông điệp lỗi nếu thất bại */
  error_message?: string
  /** Thời điểm gửi thử */
  sent_at: string
  /** Dữ liệu phản hồi thô (dùng khi dev_mode=1) */
  raw_payload?: unknown
}
