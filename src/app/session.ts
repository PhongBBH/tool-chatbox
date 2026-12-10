import { computed, ref } from 'vue'
import type {
  ISessionState,
  IToolConfigUiFrame,
  SupportedLocale,
} from '@/types/retion'

/**
 * Quản lý phiên làm việc và ngữ cảnh khung iframe của RETION Agent Settings.
 *
 * WHY tuân thủ nghiêm ngặt quy tắc RETION:
 * 1. Bắt buộc lưu vào `sessionStorage` (tuyệt đối không dùng `localStorage`) để mở 2 tab
 *    cấu hình 2 agent khác nhau không đè phiên của nhau.
 * 2. Xoá ngay `access_token` khỏi thanh địa chỉ bằng `history.replaceState` để không lộ token
 *    vào lịch sử trình duyệt, log hay khi sao chép URL.
 * 3. Phải chạy TRƯỚC khi khởi tạo Vue Router.
 */

const STORAGE_KEY_PREFIX = 'retion_tool_config_chatbox_'
const KEY_ACCESS_TOKEN = `${STORAGE_KEY_PREFIX}access_token`
const KEY_LOCALE = `${STORAGE_KEY_PREFIX}locale`
const KEY_PAGE_ID = `${STORAGE_KEY_PREFIX}page_id`
const KEY_AGENT_ID = `${STORAGE_KEY_PREFIX}agent_id`
const KEY_WORKFLOW_NAME = `${STORAGE_KEY_PREFIX}workflow_name`
const KEY_TOOL_NAME = `${STORAGE_KEY_PREFIX}tool_name`
const KEY_DEV_MODE = `${STORAGE_KEY_PREFIX}dev_mode`
const KEY_DEMO_MODE = `${STORAGE_KEY_PREFIX}demo_mode`

const DEFAULT_LOCALE: SupportedLocale = 'vi'
const DEFAULT_TOOL_NAME = 'send_org_msg'
const DEFAULT_WORKFLOW_NAME = 'org_notify'
const ENABLED_FLAG = '1'

/** State reactive lưu phiên làm việc hiện tại */
const session_state = ref<ISessionState>({
  access_token: '',
  locale: DEFAULT_LOCALE,
  page_id: '',
  agent_id: '',
  is_demo_mode: false,
})

/** State reactive lưu thông tin ngữ cảnh tool do trang cha truyền qua URL */
const frame_state = ref<IToolConfigUiFrame>({
  tool_name: DEFAULT_TOOL_NAME,
  workflow_name: DEFAULT_WORKFLOW_NAME,
  dev_mode: false,
})

/** Chuẩn hoá mã ngôn ngữ về vi hoặc en */
function normalizeLocale(raw_locale: string | null): SupportedLocale {
  if (!raw_locale) return DEFAULT_LOCALE
  const LOWER_LOCALE = raw_locale.toLowerCase()
  return LOWER_LOCALE.startsWith('en') ? 'en' : 'vi'
}

/** Đọc giá trị từ sessionStorage an toàn khi trình duyệt hạn chế storage */
function safeReadStorage(storage_key: string): string {
  try {
    return window.sessionStorage.getItem(storage_key) || ''
  } catch (e) {
    return ''
  }
}

/** Ghi giá trị vào sessionStorage an toàn */
function safeWriteStorage(storage_key: string, storage_value: string): void {
  try {
    if (storage_value) window.sessionStorage.setItem(storage_key, storage_value)
    else window.sessionStorage.removeItem(storage_key)
  } catch (e) {
    // bỏ qua nếu iframe bị chặn storage cục bộ
  }
}

/**
 * Khởi tạo phiên từ URL query string do trang cha RETION truyền vào và gỡ `access_token` khỏi URL.
 * Phải gọi một lần trong `src/main.ts` trước khi gọi `createRouter`.
 */
export function initSession(): void {
  const URL_PARAMS = new URLSearchParams(window.location.search)

  const QUERY_TOKEN = URL_PARAMS.get('access_token')
  const QUERY_LOCALE = URL_PARAMS.get('locale')
  const QUERY_PAGE_ID = URL_PARAMS.get('page_id')
  const QUERY_AGENT_ID = URL_PARAMS.get('agent_id')
  const QUERY_WORKFLOW_NAME = URL_PARAMS.get('workflow_name')
  const QUERY_TOOL_NAME = URL_PARAMS.get('tool_name')
  const QUERY_DEV_MODE = URL_PARAMS.get('dev_mode')
  const QUERY_DEMO_MODE = URL_PARAMS.get('demo')

  // Nếu có tham số mới từ URL trang cha thì cập nhật sessionStorage, không thì đọc lại phiên hiện tại của tab
  const RESOLVED_TOKEN =
    QUERY_TOKEN !== null ? QUERY_TOKEN : safeReadStorage(KEY_ACCESS_TOKEN)
  const RESOLVED_LOCALE = normalizeLocale(
    QUERY_LOCALE !== null ? QUERY_LOCALE : safeReadStorage(KEY_LOCALE),
  )
  const RESOLVED_PAGE_ID =
    QUERY_PAGE_ID !== null ? QUERY_PAGE_ID : safeReadStorage(KEY_PAGE_ID)
  const RESOLVED_AGENT_ID =
    QUERY_AGENT_ID !== null ? QUERY_AGENT_ID : safeReadStorage(KEY_AGENT_ID)
  const RESOLVED_WORKFLOW_NAME =
    QUERY_WORKFLOW_NAME !== null
      ? QUERY_WORKFLOW_NAME
      : safeReadStorage(KEY_WORKFLOW_NAME) || DEFAULT_WORKFLOW_NAME
  const RESOLVED_TOOL_NAME =
    QUERY_TOOL_NAME !== null
      ? QUERY_TOOL_NAME
      : safeReadStorage(KEY_TOOL_NAME) || DEFAULT_TOOL_NAME
  const RESOLVED_DEV_MODE =
    QUERY_DEV_MODE !== null
      ? QUERY_DEV_MODE === ENABLED_FLAG
      : safeReadStorage(KEY_DEV_MODE) === ENABLED_FLAG
  const RESOLVED_DEMO_MODE =
    QUERY_DEMO_MODE !== null
      ? QUERY_DEMO_MODE === ENABLED_FLAG
      : safeReadStorage(KEY_DEMO_MODE) === ENABLED_FLAG

  safeWriteStorage(KEY_ACCESS_TOKEN, RESOLVED_TOKEN)
  safeWriteStorage(KEY_LOCALE, RESOLVED_LOCALE)
  safeWriteStorage(KEY_PAGE_ID, RESOLVED_PAGE_ID)
  safeWriteStorage(KEY_AGENT_ID, RESOLVED_AGENT_ID)
  safeWriteStorage(KEY_WORKFLOW_NAME, RESOLVED_WORKFLOW_NAME)
  safeWriteStorage(KEY_TOOL_NAME, RESOLVED_TOOL_NAME)
  safeWriteStorage(KEY_DEV_MODE, RESOLVED_DEV_MODE ? ENABLED_FLAG : '')
  safeWriteStorage(KEY_DEMO_MODE, RESOLVED_DEMO_MODE ? ENABLED_FLAG : '')

  session_state.value = {
    access_token: RESOLVED_TOKEN,
    locale: RESOLVED_LOCALE,
    page_id: RESOLVED_PAGE_ID,
    agent_id: RESOLVED_AGENT_ID,
    is_demo_mode: RESOLVED_DEMO_MODE,
  }

  frame_state.value = {
    tool_name: RESOLVED_TOOL_NAME,
    workflow_name: RESOLVED_WORKFLOW_NAME,
    dev_mode: RESOLVED_DEV_MODE,
  }

  // Bắt buộc gỡ access_token khỏi URL ngay sau khi đọc để tránh lộ token
  if (URL_PARAMS.has('access_token')) {
    URL_PARAMS.delete('access_token')
    const CLEAN_QUERY = URL_PARAMS.toString()
    const CLEAN_URL = CLEAN_QUERY
      ? `${window.location.pathname}?${CLEAN_QUERY}${window.location.hash}`
      : `${window.location.pathname}${window.location.hash}`
    window.history.replaceState(null, '', CLEAN_URL)
  }
}

/**
 * Đọc thông tin khung iframe hiện tại (workflow_name, tool_name, dev_mode).
 */
export function readToolConfigUiFrame(): IToolConfigUiFrame {
  return frame_state.value
}

/**
 * Truy cập phiên làm việc reactive của tab hiện tại và tiện ích kiểm tra đủ phiên.
 */
export function useSession() {
  const HAS_SESSION = computed(() =>
    Boolean(
      session_state.value.is_demo_mode ||
        (session_state.value.access_token && session_state.value.agent_id),
    ),
  )

  /** Đổi ngôn ngữ giao diện trực tiếp (hữu ích khi kiểm thử cục bộ ở chế độ demo) */
  function setLocale(next_locale: SupportedLocale): void {
    session_state.value = { ...session_state.value, locale: next_locale }
    safeWriteStorage(KEY_LOCALE, next_locale)
  }

  /** Bật nhanh chế độ xem trước với dữ liệu mẫu khi mở ngoài iframe */
  function enableDemoPreview(): void {
    session_state.value = {
      ...session_state.value,
      is_demo_mode: true,
      page_id: session_state.value.page_id || '688349558416282414',
      agent_id: session_state.value.agent_id || 'demo_agent_v3_001',
    }
    safeWriteStorage(KEY_DEMO_MODE, ENABLED_FLAG)
  }

  return {
    session_state,
    frame_state,
    HAS_SESSION,
    setLocale,
    enableDemoPreview,
  }
}

/** Lấy nhanh JWT người dùng hiện tại cho tầng gọi HTTP */
export function getAccessToken(): string {
  return session_state.value.access_token
}
