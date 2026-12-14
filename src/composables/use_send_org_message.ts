import { cloneDeep, isArray, orderBy, uniq, uniqBy, values } from 'lodash-es'
import { computed, ref, watch } from 'vue'
import {
  CONVERSATION_PAGE_LIMIT,
  getAvailablePages,
  listHarnessSecrets,
  readConversations,
  readHarnessDefaultConfig,
  readLinkOrg,
  readOrganizations,
  readPageSetting,
  sendTestMessageViaPublicApi,
  setHarnessSecret,
  updateAgentWorkflowConfigs,
  type ConversationDisplayStyle,
} from '@/api/retion_api'
import { RETION_HOSTS, TOOL_SEND_MESSAGE_ENDPOINT } from '@/app/hosts'
import { notifyParentToolConfigSaved } from '@/app/iframe_height'
import { useSession } from '@/app/session'
import { showToast } from '@/composables/use_toast'
import { useI18n } from '@/i18n/messages'
import type {
  IConversationRecord,
  IHarnessSecretMeta,
  IMemoryConfig,
  IMemoryStorageConfig,
  IMemoryStoreConfig,
  IMemoryWriterConfig,
  IOrgInfo,
  IPageSetting,
  IPageSummary,
  ITargetDestination,
  ITestSendResult,
  IToolConfig,
  IWorkflowConfig,
} from '@/types/retion'

/**
 * Composable trung tâm quản lý trạng thái và toàn bộ luồng nghiệp vụ cho màn hình
 * cấu hình công cụ "Gửi tin nhắn trong tổ chức" (/send-org-message).
 *
 * WHY gom toàn bộ state và logic đọc/ghi vào đây:
 * - Tách bạch hoàn toàn giữa giao diện Vue và luồng gọi nhiều API RETION.
 * - Hỗ trợ cả 1 đích nhận cố định lẫn nhiều đích trên cùng 1 trang (tự sinh enum + quy tắc AI).
 * - Tự xử lý chế độ xem trước cục bộ (?demo=1) để kiểm thử UI trước khi nhúng vào iframe thật.
 */

const SECRET_PREFIX = 'ORG_MSG_TOKEN_'
const SECRET_MAX_LENGTH = 64
const MULTI_TARGET_PLACEHOLDER = '{{args.client_id}}'
const MESSAGE_PLACEHOLDER = '{{args.message}}'
const DEFAULT_TOOL_TIMEOUT_MS = 15_000
const DEFAULT_ERROR_CODE = 'SEND_ORG_MESSAGE_FAILED'
const DEFAULT_ERROR_HINT =
  'Chưa gửi được tin nhắn sang nhóm/hội thoại nội bộ. DỪNG gọi lại công cụ này (trả tools: []), trả lời khách bình thường và TUYỆT ĐỐI không nói đã chuyển thông tin cho bộ phận liên quan xong.'
const CLIENT_ID_LINE_PREFIX = '• User Id: '
const CLIENT_ID_PLACEHOLDER = '{{ctx.client_id}}'
const CHAT_LINK_LINE_PREFIX = '• Link chat: '
const DEFAULT_CHAT_LINK_TEMPLATE =
  'https://retion.ai/chat/dashboard/chat?p={{ctx.page_id}}&u={{ctx.client_id}}'
const LEGACY_MESSAGE_DESCRIPTIONS = [
  'Nội dung tin nhắn hoàn chỉnh gửi vào nhóm/hội thoại nội bộ, tóm tắt gọn gàng đầy đủ thông tin khách đã chốt. Không bịa thêm thông tin.',
  'Nội dung tin nhắn tóm tắt thông tin gửi vào nhóm/hội thoại nội bộ.',
]
const DEFAULT_MESSAGE_DESCRIPTION =
  'Nội dung tin nhắn hoàn chỉnh gửi vào nhóm/hội thoại nội bộ, tóm tắt gọn gàng đầy đủ thông tin nhận diện (tên khách, SĐT nếu có, giờ/ngày/số người/sản phẩm/dịch vụ...). Khi CẬP NHẬT hoặc HỦY đơn đã chốt trước đó, BẮT BUỘC ghi rõ nhãn [CẬP NHẬT] hoặc [HỦY] kèm lại đầy đủ thông tin nhận diện đơn để bộ phận nội bộ đối chiếu. TUYỆT ĐỐI không bịa thông tin khách chưa cung cấp.'
const ALL_ORGS_FILTER = '__ALL__'
const PLATFORM_ZALO_PERSONAL = 'ZALO_PERSONAL'
const DEMO_NETWORK_DELAY_MS = 350
/** Giới hạn tối đa số nhóm/hội thoại trong 1 công cụ để tránh Zalo/Meta đánh spam và quá tải lượt gọi AI */
export const MAX_SELECTED_TARGETS = 5

/** Nguồn gốc token sẽ dùng để đồng bộ vào Agent Secret Store */
export type TokenSourceKind = 'page_token' | 'org_secret' | 'existing_secret' | 'manual' | 'missing'

/** Chế độ gửi khi chọn từ 2 nhóm trở lên trên cùng 1 trang */
export type MultiTargetDeliveryMode = 'broadcast' | 'selective'

const BROADCAST_MARKER = '[CHẾ ĐỘ GỬI ĐỒNG LOẠT]'
const SELECTIVE_MARKER = '[CHẾ ĐỘ CHỌN LỌC]'
const ANTI_DUP_DESCRIPTION_PREFIX = '[Chống gửi trùng]'
const DESCRIPTION_MULTI_BLOCK_REGEX = /\n?\[Chế độ nhiều nhóm:[^\n]*/g
const DESCRIPTION_ANTI_DUP_BLOCK_REGEX = /\n?\[Chống gửi trùng\][^\n]*/g
const ANTI_DUP_MEMORY_STORE_NAME = 'org_notify_sent'
const ANTI_DUP_MEMORY_TOOL_NAME = 'memory_org_notify_sent'
/** Thời gian sống của bộ nhớ chống trùng (30 phút) để khách quen quay lại sau đó vẫn đặt được đơn tương tự */
const ANTI_DUP_MEMORY_TTL_MS = 30 * 60 * 1_000
const ANTI_DUP_MEMORY_MAX_ITEMS = 5
const ANTI_DUP_MEMORY_MAX_LENGTH = 500
const SHORTTIME_MEMORY_URL_KEYWORD = 'harness_memory_shorttime'

/** Kho lưu trữ bộ nhớ ngắn hạn chuẩn của RETION Harness dùng làm phương án dự phòng */
const DEFAULT_SHORTTIME_MEMORY_STORAGE: IMemoryStorageConfig = {
  read: {
    request: {
      method: 'POST',
      url: 'http://10.10.0.40:1366/v1/llm/private/harness_memory_shorttime/read',
      body: { keys: '{{args.keys}}' },
      error_code: 'MEMORY_READ_FAILED',
    },
    result: { path: 'data' },
  },
  write: {
    request: {
      method: 'POST',
      url: 'http://10.10.0.40:1366/v1/llm/private/harness_memory_shorttime/write',
      body: { patches: '{{args.patches}}' },
      error_code: 'MEMORY_WRITE_FAILED',
    },
    result: { path: 'data' },
  },
  remove: {
    request: {
      method: 'POST',
      url: 'http://10.10.0.40:1366/v1/llm/private/harness_memory_shorttime/remove',
      body: { keys: '{{args.keys}}' },
      error_code: 'MEMORY_REMOVE_FAILED',
    },
    result: { path: 'data' },
  },
}

/** Gỡ các khối ghi chú tự sinh cũ (chế độ nhiều nhóm & chống gửi trùng) trước khi ghép bản mới */
function stripManagedDescriptionBlocks(raw_description: string): string {
  return raw_description
    .replace(DESCRIPTION_MULTI_BLOCK_REGEX, '')
    .replace(DESCRIPTION_ANTI_DUP_BLOCK_REGEX, '')
    .trim()
}

/** Tạo dòng mô tả chống gửi trùng đặt ở ĐẦU `tool.description` để ép model `reasoning_effort: none` đối chiếu bộ nhớ ngay trong `thinking` */
function buildAntiDupDescriptionLine(): string {
  return `${ANTI_DUP_DESCRIPTION_PREFIX} BẮT BUỘC kiểm tra kết quả nhớ ${ANTI_DUP_MEMORY_TOOL_NAME} ở đầu hội thoại TRƯỚC KHI GỌI và nêu rõ trong "thinking": (1) TUYỆT ĐỐI KHÔNG gọi khi khách mới HỎI / đang cân nhắc / thiếu thông tin bắt buộc trợ lý còn cần hỏi thêm (vd "đặt bàn 2 người" chưa có giờ, "cho anh đổi giờ đc kh?" chưa nói giờ mới, "hủy có mất phí không?", hoặc hỏi lại/thắc mắc tiện ích kèm số đơn cũ như "bàn 5 người 17h có phòng riêng không?"); (2) Nếu ${ANTI_DUP_MEMORY_TOOL_NAME} ĐÃ có last_sent_message khớp đơn hiện tại VÀ tin nhắn MỚI NHẤT không đổi/hủy thông tin cụ thể (áp dụng MỌI ngôn ngữ Việt/Anh/teencode/emoji, kể cả câu có chữ "chốt" như "oke chốt vậy nhé", "chốt đơn giúp anh", "chốt nhé", "ok deal", "confirmed", "oke em", "vâng", "cảm ơn", "👍") -> ĐÃ GỬI RỒI, BẮT BUỘC trả tools: []; (3) CHỈ gọi khi: (a) khách chốt đơn/lịch ĐỦ thông tin chưa có trong bộ nhớ, (b) khách nêu RÕ GIÁ TRỊ THAY ĐỔI cụ thể (giờ/ngày/số người/SĐT/món mới -> ghi nhãn [CẬP NHẬT] kèm đầy đủ thông tin nhận diện đơn), hoặc (c) khách xác nhận HỦY HẲN đơn đã chốt (-> ghi nhãn [HỦY] kèm đầy đủ thông tin nhận diện đơn).`
}

/** Tạo dòng nhắc đối chiếu bộ nhớ gắn vào `workflow.instruction` để đồng bộ với mô tả tool */
function buildWorkflowAntiDupLine(composite_tool_name: string): string {
  return `${ANTI_DUP_DESCRIPTION_PREFIX} Trước khi gọi ${composite_tool_name}, PHẢI đối chiếu ${ANTI_DUP_MEMORY_TOOL_NAME}.last_sent_message và ghi vào "thinking": (1) Khách mới hỏi/thiếu thông tin/hỏi đổi chưa có giá trị mới/hỏi lại đơn cũ -> tools: []; (2) Đơn đã trùng last_sent_message và khách không đổi/hủy gì (mọi ngôn ngữ Việt/Anh/teencode/emoji, kể cả "oke chốt vậy nhé", "ok deal", "oke em", "cảm ơn") -> tools: []; (3) Chỉ gọi khi chốt đủ thông tin mới, đổi giá trị cụ thể ([CẬP NHẬT]), hoặc xác nhận hủy hẳn ([HỦY]).`
}

/** Kiểm tra một đối tượng `storage` có đủ 3 endpoint đọc/ghi/xoá hợp lệ hay không */
function hasValidMemoryStorage(
  storage_candidate?: IMemoryStorageConfig,
): storage_candidate is IMemoryStorageConfig {
  return Boolean(
    storage_candidate?.read &&
      storage_candidate?.write &&
      storage_candidate?.remove,
  )
}

/** Tìm cấu hình `storage` bộ nhớ ngắn hạn trong danh sách kho nhớ có sẵn */
function findShorttimeStorageInStores(
  stores?: IMemoryStoreConfig[],
): IMemoryStorageConfig | undefined {
  if (!isArray(stores)) return undefined
  for (const STORE_ENTRY of stores) {
    if (!hasValidMemoryStorage(STORE_ENTRY.storage)) continue
    const READ_REQ = STORE_ENTRY.storage.read?.request as
      | Record<string, unknown>
      | undefined
    const READ_URL = typeof READ_REQ?.url === 'string' ? READ_REQ.url : ''
    if (READ_URL.includes(SHORTTIME_MEMORY_URL_KEYWORD))
      return STORE_ENTRY.storage
  }
  return undefined
}

/** Tạo cặp quy tắc ghi `writers` (nội dung + message_id) cho danh sách tên tool ghép `<workflow>_<tool>` */
function buildWritersForTools(
  composite_tool_names: string[],
): IMemoryWriterConfig[] {
  const WRITERS: IMemoryWriterConfig[] = []
  for (const TOOL_NAME of uniq(composite_tool_names.filter(Boolean))) {
    WRITERS.push(
      {
        key: 'last_sent_message',
        from: 'tool_args',
        tool: TOOL_NAME,
        path: 'message',
        mode: 'set',
        only_on_success: true,
      },
      {
        key: 'last_sent_message_id',
        from: 'tool_result',
        tool: TOOL_NAME,
        path: 'data.message_id',
        mode: 'set',
        only_on_success: true,
      },
    )
  }
  return WRITERS
}

/** Gom tất cả tên ghép `<workflow>_<tool>` đang bật của công cụ gửi tin trong trợ lý để không bị ghi đè khi cài ở nhiều quy trình */
function collectActiveOrgMsgCompositeNames(
  workflows: IWorkflowConfig[],
  target_tool_name: string,
): string[] {
  const FOUND_NAMES: string[] = []
  for (const WF_ENTRY of workflows) {
    if (WF_ENTRY.is_active === false || !isArray(WF_ENTRY.tools)) continue
    for (const TOOL_ENTRY of WF_ENTRY.tools) {
      if (TOOL_ENTRY.is_active === false) continue
      const IS_SAME_TOOL =
        TOOL_ENTRY.name === target_tool_name ||
        TOOL_ENTRY.request?.url === TOOL_SEND_MESSAGE_ENDPOINT
      if (!IS_SAME_TOOL) continue
      const COMPOSITE = WF_ENTRY.name
        ? `${WF_ENTRY.name}_${TOOL_ENTRY.name}`
        : TOOL_ENTRY.name
      FOUND_NAMES.push(COMPOSITE)
    }
  }
  return uniq(FOUND_NAMES)
}

/** Dựng cấu hình kho nhớ chống gửi trùng (TTL 30 phút) hỗ trợ 1 hoặc nhiều quy trình cùng dùng công cụ này */
function buildAntiDupMemoryStore(params: {
  composite_tool_names: string[]
  storage: IMemoryStorageConfig
}): IMemoryStoreConfig {
  const CLEAN_NAMES = uniq(params.composite_tool_names.filter(Boolean))
  const TOOLS_LABEL = CLEAN_NAMES.join(' / ') || 'send_org_msg'
  return {
    is_active: true,
    name: ANTI_DUP_MEMORY_STORE_NAME,
    scope: 'client',
    ttl: ANTI_DUP_MEMORY_TTL_MS,
    storage: cloneDeep(params.storage),
    max_items: ANTI_DUP_MEMORY_MAX_ITEMS,
    max_length: ANTI_DUP_MEMORY_MAX_LENGTH,
    as_tool: {
      is_active: true,
      name: ANTI_DUP_MEMORY_TOOL_NAME,
      description: `Nội dung thông báo nội bộ ĐÃ GỬI THÀNH CÔNG ở các lượt TRƯỚC (tự hết hạn sau 30 phút) — ĐÃ nằm sẵn ở đầu hội thoại. Đây KHÔNG phải công cụ để gọi: KHÔNG gọi tool này, đọc thẳng kết quả có sẵn. QUY TẮC CHỐNG GỬI TRÙNG: (1) Khách mới hỏi, thiếu thông tin bắt buộc, hỏi ý định đổi ('đổi giờ đc kh?') chưa nói giá trị mới, hỏi chính sách hủy, hoặc hỏi lại/thắc mắc tiện ích kèm số đơn cũ -> KHÔNG gọi ${TOOLS_LABEL}; (2) Đơn trùng last_sent_message và tin nhắn MỚI NHẤT không đổi/hủy cụ thể (mọi ngôn ngữ Việt/Anh/teencode/emoji, kể cả 'oke chốt vậy nhé', 'chốt nhé', 'ok deal', 'confirmed', 'oke em', 'cảm ơn', '👍') -> ĐÃ GỬI RỒI, TUYỆT ĐỐI KHÔNG gọi ${TOOLS_LABEL}; (3) CHỈ gọi ${TOOLS_LABEL} khi có đơn mới đủ thông tin, khách nêu rõ giá trị thay đổi cụ thể ([CẬP NHẬT]), hoặc xác nhận hủy hẳn đơn đã chốt ([HỦY]).`,
      targets: ['classify', 'responder'],
      keys: ['last_sent_message', 'last_sent_message_id'],
    },
    writers: buildWritersForTools(CLEAN_NAMES),
  }
}

/**
 * Gộp kho nhớ chống gửi trùng vào `ai_agent_memory` hiện có của trợ lý mà không ảnh hưởng
 * các kho nhớ khác (như `profile`, `product`) và vẫn giữ theo dõi cho các quy trình khác cùng cài công cụ này.
 */
function buildNextAgentMemory(params: {
  existing_memory?: IMemoryConfig
  composite_tool_name: string
  active_composite_tool_names: string[]
  is_enabled: boolean
  resolved_storage: IMemoryStorageConfig
}): IMemoryConfig | undefined {
  const BASE_MEMORY: IMemoryConfig = params.existing_memory
    ? cloneDeep(params.existing_memory)
    : {}
  const STORES_CLONE: IMemoryStoreConfig[] = isArray(BASE_MEMORY.stores)
    ? cloneDeep(BASE_MEMORY.stores)
    : []
  const EXISTING_INDEX = STORES_CLONE.findIndex(
    store_entry => store_entry.name === ANTI_DUP_MEMORY_STORE_NAME,
  )
  const EXISTING_STORE =
    EXISTING_INDEX >= 0 ? STORES_CLONE[EXISTING_INDEX] : undefined
  const ACTIVE_SET = new Set(params.active_composite_tool_names)

  // Giữ lại các tool nguồn khác đã bật trong kho nhớ và vẫn còn tồn tại trên trợ lý
  const OTHER_TRACKED_TOOLS = uniq(
    (EXISTING_STORE?.writers || [])
      .map(writer_entry => writer_entry.tool)
      .filter(
        tool_name =>
          tool_name !== params.composite_tool_name &&
          (!ACTIVE_SET.size || ACTIVE_SET.has(tool_name)),
      ),
  )

  if (!params.is_enabled) {
    if (EXISTING_INDEX < 0) return undefined
    if (OTHER_TRACKED_TOOLS.length) {
      STORES_CLONE[EXISTING_INDEX] = buildAntiDupMemoryStore({
        composite_tool_names: OTHER_TRACKED_TOOLS,
        storage: hasValidMemoryStorage(EXISTING_STORE?.storage)
          ? EXISTING_STORE.storage
          : params.resolved_storage,
      })
    } else {
      STORES_CLONE[EXISTING_INDEX] = {
        ...STORES_CLONE[EXISTING_INDEX],
        is_active: false,
      }
    }
    return {
      ...BASE_MEMORY,
      stores: STORES_CLONE,
    }
  }

  const NEXT_TRACKED_TOOLS = uniq([
    ...OTHER_TRACKED_TOOLS,
    params.composite_tool_name,
  ])
  const MANAGED_STORE = buildAntiDupMemoryStore({
    composite_tool_names: NEXT_TRACKED_TOOLS,
    storage: params.resolved_storage,
  })
  if (EXISTING_INDEX >= 0) STORES_CLONE[EXISTING_INDEX] = MANAGED_STORE
  else STORES_CLONE.push(MANAGED_STORE)

  return {
    ...BASE_MEMORY,
    is_active: true,
    stores: STORES_CLONE,
  }
}

/** Tạo tên khoá bí mật hợp lệ theo luật RETION (`^[A-Za-z_][A-Za-z0-9_]{0,63}$`) */
function buildSecretNameForPage(target_page_id: string): string {
  const CLEAN_SUFFIX = target_page_id
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/^_+/, '')
  const RAW_NAME = `${SECRET_PREFIX}${CLEAN_SUFFIX || 'DEFAULT'}`
  return RAW_NAME.slice(0, SECRET_MAX_LENGTH)
}

/** Tách tên khoá bí mật từ chuỗi `{{secret.TEN_KHOA}}` trong header Authorization */
function extractSecretNameFromHeader(auth_header: unknown): string {
  if (typeof auth_header !== 'string') return ''
  const MATCH = auth_header.trim().match(/^\{\{secret\.([A-Za-z_][A-Za-z0-9_]*)\}\}$/)
  return MATCH?.[1] || ''
}

/** Phân tích danh sách đích từ mô tả enum đã lưu trước đó để khôi phục nhãn + quy tắc */
function parseMultiTargetDescriptions(
  raw_description: string,
): Record<string, { label: string; purpose: string }> {
  const PARSED_MAP: Record<string, { label: string; purpose: string }> = {}
  const LINES = raw_description.split(/\r?\n/)
  for (const LINE of LINES) {
    // Khớp khuôn `- [5030376173276568940] Nhóm Bếp: Khi khách chốt đơn`
    const MATCH = LINE.trim().match(/^-\s*\[([^\]]+)\]\s*([^:\n]*?)(?::\s*(.*))?$/)
    if (!MATCH) continue
    const TARGET_ID = MATCH[1].trim()
    const TARGET_LABEL = (MATCH[2] || '').trim()
    const TARGET_PURPOSE = (MATCH[3] || '').trim()
    PARSED_MAP[TARGET_ID] = {
      label: TARGET_LABEL || TARGET_ID,
      purpose: TARGET_PURPOSE,
    }
  }
  return PARSED_MAP
}

/** Chuẩn hoá bỏ dấu tiếng Việt để tìm kiếm trang / hội thoại thân thiện */
function normalizeVietnameseSearch(raw_text: string): string {
  return raw_text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

/** Dữ liệu mẫu dùng riêng khi mở `?demo=1` để kiểm thử giao diện cục bộ */
const DEMO_ORGS: IOrgInfo[] = [
  {
    org_id: '19850b834e364eed5e1ac9627abcdafb',
    org_info: { org_name: 'Support 2 (Demo)' },
    current_ms: { ms_role: 'ADMIN' },
  },
  {
    org_id: 'demo_org_cuon_sen',
    org_info: { org_name: 'Nhà hàng Cuốn Sen (Demo)' },
    current_ms: { ms_role: 'ADMIN' },
  },
]

const DEMO_PAGES: IPageSummary[] = [
  {
    fb_page_id: '688349558416282414',
    name: 'Đại Nam (Zalo Cá nhân)',
    type: 'ZALO_PERSONAL',
    org_id: '19850b834e364eed5e1ac9627abcdafb',
  },
  {
    fb_page_id: '900112233445566778',
    name: 'Cuốn Sen - Zalo Quản lý',
    type: 'ZALO_PERSONAL',
    org_id: 'demo_org_cuon_sen',
  },
  {
    fb_page_id: '102938475610293847',
    name: 'Fanpage Cuốn Sen Official',
    type: 'FB_MESS',
    org_id: 'demo_org_cuon_sen',
  },
]

const DEMO_CONVERSATIONS_BY_PAGE: Record<string, IConversationRecord[]> = {
  '688349558416282414': [
    {
      fb_page_id: '688349558416282414',
      fb_client_id: '5030376173276568940',
      client_name: 'Nhóm Bếp & Đặt Bàn Đại Nam',
      is_group: true,
      platform_type: 'ZALO_PERSONAL',
      last_message: 'Bàn 4 khách 19h đã xác nhận',
      last_message_time: Date.now() - 120_000,
    },
    {
      fb_page_id: '688349558416282414',
      fb_client_id: '6041289112233445566',
      client_name: 'Nhóm CSKH & Xử Lý Khiếu Nại',
      is_group: true,
      platform_type: 'ZALO_PERSONAL',
      last_message: 'Khách hỏi đổi khung giờ tối thứ 7',
      last_message_time: Date.now() - 480_000,
    },
    {
      fb_page_id: '688349558416282414',
      fb_client_id: '7052398001122334455',
      client_name: 'Nhóm Quản Lý Ca Tối',
      is_group: true,
      platform_type: 'ZALO_PERSONAL',
      last_message: 'Báo cáo doanh thu ca trưa',
      last_message_time: Date.now() - 1_500_000,
    },
    {
      fb_page_id: '688349558416282414',
      fb_client_id: '881234567890123456',
      client_name: 'Anh Minh (Quản lý trực)',
      is_group: false,
      platform_type: 'ZALO_PERSONAL',
      last_message: 'Ok em gửi qua đây nhé',
      last_message_time: Date.now() - 3_600_000,
    },
  ],
  '900112233445566778': [
    {
      fb_page_id: '900112233445566778',
      fb_client_id: '991002003004005006',
      client_name: 'Cuốn Sen - Nhóm Bếp Cơ Sở Q1',
      is_group: true,
      platform_type: 'ZALO_PERSONAL',
      last_message: 'Ra thêm 2 mẹt cuốn đặc biệt',
      last_message_time: Date.now() - 60_000,
    },
    {
      fb_page_id: '900112233445566778',
      fb_client_id: '991002003004005007',
      client_name: 'Cuốn Sen - Nhóm Bếp Cơ Sở Q3',
      is_group: true,
      platform_type: 'ZALO_PERSONAL',
      last_message: 'Bàn VIP 2 đã đặt cọc',
      last_message_time: Date.now() - 240_000,
    },
  ],
}

/** Composable chính cho màn `/send-org-message` */
export function useSendOrgMessage() {
  const { session_state, frame_state } = useSession()
  const { t } = useI18n()

  // Trạng thái tải dữ liệu
  const is_initializing = ref(true)
  const is_loading_conversations = ref(false)
  const is_loading_more_conversations = ref(false)
  const has_more_conversations = ref(false)
  const conversation_next_after = ref<unknown[] | undefined>(undefined)
  let conversation_request_seq = 0
  const is_loading_page_token = ref(false)
  const is_saving = ref(false)
  const is_syncing_token = ref(false)
  const is_testing_send = ref(false)
  const has_just_saved = ref(false)
  const save_error_message = ref('')
  const init_error_message = ref('')

  // Dữ liệu gốc từ RETION
  const agent_setting = ref<IPageSetting | null>(null)
  const matched_workflow_name = ref('')
  const matched_tool_config = ref<IToolConfig | null>(null)
  const harness_secrets = ref<IHarnessSecretMeta[]>([])
  const org_records = ref<IOrgInfo[]>([])
  const page_records = ref<IPageSummary[]>([])
  const conversation_records = ref<IConversationRecord[]>([])

  // Lựa chọn trên form
  const selected_org_id = ref(ALL_ORGS_FILTER)
  const page_search_keyword = ref('')
  const selected_page_id = ref('')
  const selected_page_update_token = ref('')
  const manual_auth_token = ref('')
  const existing_secret_name = ref('')

  const conversation_filter_style = ref<ConversationDisplayStyle>('GROUP')
  const conversation_search_keyword = ref('')
  const selected_targets = ref<ITargetDestination[]>([])
  const multi_target_mode = ref<MultiTargetDeliveryMode>('broadcast')
  const append_client_id = ref(false)
  const append_chat_link = ref(false)
  const chat_link_template = ref(DEFAULT_CHAT_LINK_TEMPLATE)

  // Nhập thủ công client_id dự phòng
  const manual_client_id = ref('')
  const manual_client_label = ref('')
  const manual_client_is_group = ref(true)

  // Khối gửi tin thử nghiệm
  const is_test_panel_open = ref(false)
  const test_target_client_id = ref('')
  const test_message_text = ref(t('test_default_message'))
  const last_test_result = ref<ITestSendResult | null>(null)

  /** Trang đích đang được chọn */
  const SELECTED_PAGE = computed(() =>
    page_records.value.find(
      page_entry => page_entry.fb_page_id === selected_page_id.value,
    ),
  )

  /** Tổ chức sở hữu trang đích đang chọn */
  const SELECTED_PAGE_ORG = computed(() => {
    const TARGET_ORG_ID = SELECTED_PAGE.value?.org_id
    if (!TARGET_ORG_ID) return undefined
    return org_records.value.find(org_entry => org_entry.org_id === TARGET_ORG_ID)
  })

  /** Danh sách trang sau khi lọc theo tổ chức và ô tìm kiếm */
  const FILTERED_PAGES = computed(() => {
    const NORM_KEYWORD = normalizeVietnameseSearch(page_search_keyword.value)
    return page_records.value.filter(page_entry => {
      if (
        selected_org_id.value !== ALL_ORGS_FILTER &&
        page_entry.org_id !== selected_org_id.value
      )
        return false
      if (!NORM_KEYWORD) return true
      const HAYSTACK = normalizeVietnameseSearch(
        `${page_entry.name || ''} ${page_entry.alias || ''} ${page_entry.fb_page_id} ${page_entry.type || ''}`,
      )
      return HAYSTACK.includes(NORM_KEYWORD)
    })
  })

  /** Tên khoá bí mật mục tiêu trong Agent Secret Store */
  const TARGET_SECRET_NAME = computed(() => {
    if (!selected_page_id.value) return existing_secret_name.value || ''
    // Nếu không có token mới để ghi đè và khoá cũ đã tồn tại trong agent thì giữ nguyên khoá cũ
    const HAS_FRESH_TOKEN = Boolean(
      manual_auth_token.value.trim() ||
        selected_page_update_token.value ||
        SELECTED_PAGE_ORG.value?.org_private?.org_secret_key,
    )
    if (!HAS_FRESH_TOKEN && existing_secret_name.value)
      return existing_secret_name.value
    return buildSecretNameForPage(selected_page_id.value)
  })

  /** Kiểm tra khoá bí mật mục tiêu đã tồn tại và cho phép host gửi tin chưa */
  const IS_SECRET_PRESENT_IN_AGENT = computed(() => {
    const CHECK_NAMES = [TARGET_SECRET_NAME.value, existing_secret_name.value].filter(
      Boolean,
    )
    if (!CHECK_NAMES.length) return false
    return harness_secrets.value.some(
      secret_entry =>
        CHECK_NAMES.includes(secret_entry.name) &&
        secret_entry.hosts.some(
          allowed_host =>
            allowed_host === RETION_HOSTS.PUBLIC_SEND_HOSTNAME ||
            RETION_HOSTS.PUBLIC_SEND_HOSTNAME.endsWith(`.${allowed_host}`),
        ),
    )
  })

  /** Xác định nguồn token hiện khả dụng để gửi và đồng bộ */
  const RESOLVED_TOKEN_SOURCE = computed<{
    kind: TokenSourceKind
    token_value: string
  }>(() => {
    const TRIMMED_MANUAL = manual_auth_token.value.trim()
    if (TRIMMED_MANUAL) return { kind: 'manual', token_value: TRIMMED_MANUAL }
    if (selected_page_update_token.value)
      return { kind: 'page_token', token_value: selected_page_update_token.value }
    const ORG_KEY = SELECTED_PAGE_ORG.value?.org_private?.org_secret_key
    if (ORG_KEY) return { kind: 'org_secret', token_value: ORG_KEY }
    if (IS_SECRET_PRESENT_IN_AGENT.value)
      return { kind: 'existing_secret', token_value: '' }
    return { kind: 'missing', token_value: '' }
  })

  /** Cờ xác định có phải chế độ chọn nhiều nhóm hay không */
  const IS_MULTI_TARGET_MODE = computed(() => selected_targets.value.length > 1)

  /** Cờ xác định đã đạt giới hạn tối đa số đích nhận hay chưa */
  const IS_TARGET_LIMIT_REACHED = computed(
    () => selected_targets.value.length >= MAX_SELECTED_TARGETS,
  )

  /** Cờ cảnh báo vòng lặp khi trang đích trùng với trang đang chạy trợ lý ảo */
  const SHOW_ANTI_LOOP_WARNING = computed(
    () =>
      Boolean(session_state.value.page_id) &&
      Boolean(selected_page_id.value) &&
      selected_page_id.value === session_state.value.page_id,
  )

  /** Kiểm tra có đang trộn lẫn Nhóm và Chat 1-1 trên Zalo cá nhân không */
  const HAS_MIXED_ZALO_TARGET_TYPES = computed(() => {
    if (selected_targets.value.length < 2) return false
    if (SELECTED_PAGE.value?.type !== PLATFORM_ZALO_PERSONAL) return false
    const GROUP_FLAGS = new Set(
      selected_targets.value.map(target_entry => target_entry.is_group),
    )
    return GROUP_FLAGS.size > 1
  })

  /** Cờ xác định công cụ đã cấu hình đầy đủ hay chưa */
  const CONFIG_STATUS = computed<
    'ready' | 'missing_secret' | 'incomplete' | 'tool_not_found'
  >(() => {
    if (!session_state.value.is_demo_mode && !matched_tool_config.value)
      return 'tool_not_found'
    if (!selected_page_id.value || !selected_targets.value.length)
      return 'incomplete'
    if (
      !IS_SECRET_PRESENT_IN_AGENT.value &&
      RESOLVED_TOKEN_SOURCE.value.kind === 'missing'
    )
      return 'missing_secret'
    return 'ready'
  })

  /** Dựng chuỗi template `request.body.message.text` kèm phần tự động đính kèm (nếu bật) */
  function buildMessageTextTemplate(): string {
    const LINES = [MESSAGE_PLACEHOLDER]
    if (append_client_id.value)
      LINES.push(`${CLIENT_ID_LINE_PREFIX}${CLIENT_ID_PLACEHOLDER}`)
    if (append_chat_link.value && chat_link_template.value.trim())
      LINES.push(`${CHAT_LINK_LINE_PREFIX}${chat_link_template.value.trim()}`)
    return LINES.join('\n')
  }

  /**
   * Gộp các cấu hình đang chọn trên form lên một bản tool nền (ưu tiên bản mới nhất đọc từ DB khi lưu)
   * để tránh đè mất các trường người dùng vừa sửa bên ngoài như `is_active` hay `description`.
   */
  function buildPatchedToolConfig(source_tool?: IToolConfig | null): IToolConfig {
    const BASE_TOOL: IToolConfig = source_tool
      ? cloneDeep(source_tool)
      : {
          name: frame_state.value.tool_name || 'send_org_msg',
          is_active: true,
          kind: 'write',
          title: 'Gửi tin nhắn trong tổ chức',
          summary:
            'Gửi tin nhắn thông báo vào nhóm chat hoặc hội thoại nội bộ đã cấu hình.',
          icon: 'clipboard-document-list',
          description:
            'Gửi một tin nhắn thông báo vào hội thoại hoặc nhóm chat nội bộ đã được cấu hình sẵn. Chỉ gọi khi khách đã xác nhận chốt đơn/đặt lịch đầy đủ thông tin.',
        }

    const EXISTING_HEADERS = { ...(BASE_TOOL.request?.headers || {}) }
    const SECRET_NAME =
      TARGET_SECRET_NAME.value || buildSecretNameForPage(selected_page_id.value)

    const RESOLVED_IS_GROUP = selected_targets.value.length
      ? selected_targets.value[0].is_group
      : true

    const BODY_PAYLOAD: Record<string, unknown> = {
      page_id: selected_page_id.value,
      client_id: IS_MULTI_TARGET_MODE.value
        ? MULTI_TARGET_PLACEHOLDER
        : selected_targets.value[0]?.client_id || '',
      is_group: RESOLVED_IS_GROUP,
      message: {
        text: buildMessageTextTemplate(),
      },
    }

    const EXISTING_MESSAGE_PROP = (
      BASE_TOOL.params?.properties as Record<string, unknown> | undefined
    )?.message as Record<string, unknown> | undefined
    const EXISTING_MSG_DESC =
      typeof EXISTING_MESSAGE_PROP?.description === 'string'
        ? EXISTING_MESSAGE_PROP.description.trim()
        : ''
    const SHOULD_UPGRADE_MSG_DESC =
      !EXISTING_MSG_DESC ||
      LEGACY_MESSAGE_DESCRIPTIONS.includes(EXISTING_MSG_DESC)

    const MESSAGE_SCHEMA = SHOULD_UPGRADE_MSG_DESC
      ? {
          ...(EXISTING_MESSAGE_PROP || {}),
          type: 'string',
          description: DEFAULT_MESSAGE_DESCRIPTION,
        }
      : EXISTING_MESSAGE_PROP

    const CLEAN_BASE_DESC = stripManagedDescriptionBlocks(
      BASE_TOOL.description || '',
    ).replace(
      /HOẶC yêu cầu thay đổi\/bổ sung thông tin đơn đã đặt\.?/g,
      'HOẶC khách đã cung cấp RÕ GIÁ TRỊ MỚI CỤ THỂ để thay đổi đơn đã đặt (KHÔNG gọi khi khách mới hỏi "đổi đc kh?" mà chưa nói thông tin mới).',
    )
    const ANTI_DUP_LINE = buildAntiDupDescriptionLine()

    if (IS_MULTI_TARGET_MODE.value) {
      const IS_BROADCAST = multi_target_mode.value === 'broadcast'

      // Tránh câu cũ "TỐI ĐA MỘT lần." xung đột với chế độ gửi đồng loạt nhiều nhóm
      const NORMALIZED_DESC = CLEAN_BASE_DESC.replace(
        /Mỗi lượt chỉ gọi TỐI ĐA MỘT lần\./g,
        'Mỗi lượt chỉ gọi TỐI ĐA MỘT lần cho mỗi nhóm.',
      )

      if (IS_BROADCAST) {
        const TARGET_LINES = selected_targets.value.map(target_entry => {
          const CLEAN_LABEL = target_entry.label || target_entry.client_id
          return `- [${target_entry.client_id}] ${CLEAN_LABEL}`
        })
        const CLIENT_ID_DESCRIPTION = [
          `${BROADCAST_MARKER} Khi kích hoạt công cụ này, BẮT BUỘC gọi công cụ này cho TẤT CẢ các client_id dưới đây (mỗi client_id gọi đúng 1 lần trong cùng 1 lượt với cùng nội dung message):`,
          ...TARGET_LINES,
        ].join('\n')

        const BROADCAST_GUARD = ` (và CHƯA trùng ${ANTI_DUP_MEMORY_TOOL_NAME}.last_sent_message)`
        BASE_TOOL.description = [
          ANTI_DUP_LINE,
          NORMALIZED_DESC,
          `[Chế độ nhiều nhóm: GỬI ĐỒNG LOẠT] Khi cần thông báo${BROADCAST_GUARD}, BẮT BUỘC gọi công cụ này cho TẤT CẢ ${selected_targets.value.length} nhóm trong danh sách client_id (mỗi nhóm đúng 1 lần trong cùng 1 lượt).`,
        ]
          .filter(Boolean)
          .join('\n')
        BASE_TOOL.params = {
          type: 'object',
          properties: {
            client_id: {
              type: 'string',
              enum: selected_targets.value.map(
                target_entry => target_entry.client_id,
              ),
              description: CLIENT_ID_DESCRIPTION,
            },
            message: MESSAGE_SCHEMA,
          },
          required: ['client_id', 'message'],
        }
        BASE_TOOL.require_args = {
          names: ['client_id', 'message'],
          error_code: 'MISSING_REQUIRED_ARGS',
          hint: 'Cần truyền đủ client_id từng nhóm trong danh sách và nội dung message.',
        }
      } else {
        const RULE_LINES = selected_targets.value.map(target_entry => {
          const CLEAN_LABEL = target_entry.label || target_entry.client_id
          const CLEAN_PURPOSE =
            target_entry.purpose.trim() ||
            'Gửi thông báo nội bộ phù hợp vào nhóm này'
          return `- [${target_entry.client_id}] ${CLEAN_LABEL}: ${CLEAN_PURPOSE}`
        })
        const CLIENT_ID_DESCRIPTION = [
          `${SELECTIVE_MARKER} ID nhóm/hội thoại nhận tin (BẮT BUỘC chọn đúng từ danh sách):`,
          ...RULE_LINES,
        ].join('\n')

        BASE_TOOL.description = [
          ANTI_DUP_LINE,
          NORMALIZED_DESC,
          '[Chế độ nhiều nhóm: CHỌN LỌC] Chỉ chọn đúng nhóm phù hợp với quy tắc của từng client_id.',
        ]
          .filter(Boolean)
          .join('\n')
        BASE_TOOL.params = {
          type: 'object',
          properties: {
            client_id: {
              type: 'string',
              enum: selected_targets.value.map(
                target_entry => target_entry.client_id,
              ),
              description: CLIENT_ID_DESCRIPTION,
            },
            message: MESSAGE_SCHEMA,
          },
          required: ['client_id', 'message'],
        }
        BASE_TOOL.require_args = {
          names: ['client_id', 'message'],
          error_code: 'MISSING_REQUIRED_ARGS',
          hint: 'Cần chọn đúng client_id nhóm nhận từ danh sách và điền đầy đủ nội dung message.',
        }
      }
    } else {
      BASE_TOOL.description = [ANTI_DUP_LINE, CLEAN_BASE_DESC]
        .filter(Boolean)
        .join('\n')
      BASE_TOOL.params = {
        type: 'object',
        properties: {
          message: MESSAGE_SCHEMA,
        },
        required: ['message'],
      }
      BASE_TOOL.require_args = {
        names: ['message'],
        error_code: 'MISSING_REQUIRED_ARGS',
        hint: 'Cần truyền đầy đủ nội dung tin nhắn tóm tắt trước khi gửi vào nhóm nội bộ.',
      }
    }

    BASE_TOOL.request = {
      ...(BASE_TOOL.request || {}),
      method: 'POST',
      url: TOOL_SEND_MESSAGE_ENDPOINT,
      headers: {
        ...EXISTING_HEADERS,
        'Content-Type': 'application/json',
        Authorization: `{{secret.${SECRET_NAME}}}`,
      },
      body: BODY_PAYLOAD,
      timeout: BASE_TOOL.request?.timeout || DEFAULT_TOOL_TIMEOUT_MS,
      require_body: true,
      error_code: BASE_TOOL.request?.error_code || DEFAULT_ERROR_CODE,
      error_hint: BASE_TOOL.request?.error_hint || DEFAULT_ERROR_HINT,
    }

    return BASE_TOOL
  }

  /** Dựng bản xem trước của `IToolConfig` dựa trên lựa chọn hiện tại trên form */
  const GENERATED_TOOL_PATCH = computed<IToolConfig>(() =>
    buildPatchedToolConfig(matched_tool_config.value),
  )

  /** Tìm đúng workflow và tool đang mở trong `ai_agent_workflow_configs` */
  function locateToolInWorkflows(
    workflows: IWorkflowConfig[] | undefined,
  ): { workflow_name: string; tool_config: IToolConfig } | null {
    if (!isArray(workflows) || !workflows.length) return null

    const WANTED_WORKFLOW = frame_state.value.workflow_name
    const WANTED_TOOL = frame_state.value.tool_name

    // Ưu tiên khớp chính xác cả workflow_name và tool_name
    if (WANTED_WORKFLOW) {
      const EXACT_WORKFLOW = workflows.find(
        wf_entry => wf_entry.name === WANTED_WORKFLOW,
      )
      const EXACT_TOOL = EXACT_WORKFLOW?.tools?.find(
        tool_entry => tool_entry.name === WANTED_TOOL,
      )
      if (EXACT_WORKFLOW && EXACT_TOOL)
        return { workflow_name: EXACT_WORKFLOW.name, tool_config: EXACT_TOOL }
    }

    // Dự phòng tìm tool đầu tiên khớp tool_name
    for (const WORKFLOW_ENTRY of workflows) {
      const FOUND_TOOL = WORKFLOW_ENTRY.tools?.find(
        tool_entry => tool_entry.name === WANTED_TOOL,
      )
      if (FOUND_TOOL)
        return { workflow_name: WORKFLOW_ENTRY.name, tool_config: FOUND_TOOL }
    }

    return null
  }

  /** Đọc lại trạng thái đã lưu từ JSON tool hiện có lên form */
  function hydrateFormFromTool(tool_config: IToolConfig): void {
    const BODY = (tool_config.request?.body || {}) as Record<string, unknown>
    const SAVED_PAGE_ID = typeof BODY.page_id === 'string' ? BODY.page_id : ''
    const SAVED_CLIENT_ID =
      typeof BODY.client_id === 'string' ? BODY.client_id : ''
    const SAVED_IS_GROUP =
      typeof BODY.is_group === 'boolean' ? BODY.is_group : true

    existing_secret_name.value = extractSecretNameFromHeader(
      tool_config.request?.headers?.Authorization,
    )
    selected_page_id.value = SAVED_PAGE_ID

    // Khôi phục tuỳ chọn tự động đính kèm User Id / Link chat từ template message.text
    const SAVED_MESSAGE_OBJ = BODY.message as
      | Record<string, unknown>
      | undefined
    const SAVED_TEXT_TEMPLATE =
      typeof SAVED_MESSAGE_OBJ?.text === 'string'
        ? SAVED_MESSAGE_OBJ.text
        : ''
    append_client_id.value = SAVED_TEXT_TEMPLATE.includes(
      `${CLIENT_ID_LINE_PREFIX}${CLIENT_ID_PLACEHOLDER}`,
    )
    const LINK_LINE_MATCH = SAVED_TEXT_TEMPLATE.match(
      new RegExp(`^${CHAT_LINK_LINE_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(.+)$`, 'm'),
    )
    if (LINK_LINE_MATCH?.[1]) {
      append_chat_link.value = true
      chat_link_template.value = LINK_LINE_MATCH[1].trim()
    } else {
      append_chat_link.value = false
      chat_link_template.value = DEFAULT_CHAT_LINK_TEMPLATE
    }

    // Khôi phục chế độ nhiều nhóm (enum) hoặc 1 nhóm cố định
    if (SAVED_CLIENT_ID === MULTI_TARGET_PLACEHOLDER) {
      const CLIENT_PROP = (
        tool_config.params?.properties as Record<string, unknown> | undefined
      )?.client_id as { enum?: unknown[]; description?: string } | undefined
      const ENUM_IDS = isArray(CLIENT_PROP?.enum)
        ? CLIENT_PROP.enum.filter(
            (enum_val): enum_val is string =>
              typeof enum_val === 'string' && Boolean(enum_val.trim()),
          )
        : []
      const RAW_CLIENT_DESC = CLIENT_PROP?.description || ''
      const DESC_MAP = parseMultiTargetDescriptions(RAW_CLIENT_DESC)
      selected_targets.value = ENUM_IDS.map(client_id => ({
        client_id,
        label: DESC_MAP[client_id]?.label || client_id,
        is_group: SAVED_IS_GROUP,
        purpose: DESC_MAP[client_id]?.purpose || '',
      }))
      const HAS_ANY_PURPOSE = selected_targets.value.some(target_entry =>
        Boolean(target_entry.purpose.trim()),
      )
      if (RAW_CLIENT_DESC.includes(BROADCAST_MARKER))
        multi_target_mode.value = 'broadcast'
      else if (RAW_CLIENT_DESC.includes(SELECTIVE_MARKER) || HAS_ANY_PURPOSE)
        multi_target_mode.value = 'selective'
      else multi_target_mode.value = 'broadcast'
    } else if (SAVED_CLIENT_ID && !SAVED_CLIENT_ID.startsWith('{{')) {
      selected_targets.value = [
        {
          client_id: SAVED_CLIENT_ID,
          label: SAVED_CLIENT_ID,
          is_group: SAVED_IS_GROUP,
          purpose: '',
        },
      ]
    } else {
      selected_targets.value = []
    }
  }

  /** Bổ sung tên thật và tin nhắn gần nhất cho các đích đã chọn sau khi tải danh sách hội thoại */
  function enrichSelectedTargetsFromConversations(): void {
    if (!selected_targets.value.length || !conversation_records.value.length)
      return
    const CONV_MAP = new Map(
      conversation_records.value.map(conv_entry => [
        conv_entry.fb_client_id,
        conv_entry,
      ]),
    )
    selected_targets.value = selected_targets.value.map(target_entry => {
      const MATCH_CONV = CONV_MAP.get(target_entry.client_id)
      if (!MATCH_CONV) return target_entry
      const RESOLVED_NAME =
        MATCH_CONV.client_name ||
        MATCH_CONV.client_origin_name ||
        target_entry.label
      return {
        ...target_entry,
        label:
          target_entry.label === target_entry.client_id
            ? RESOLVED_NAME
            : target_entry.label,
        is_group: Boolean(MATCH_CONV.is_group),
        last_message: MATCH_CONV.last_message,
      }
    })
  }

  /** Tải danh sách hội thoại / nhóm cho trang đang chọn (hỗ trợ tải thêm phân trang ES `after`) */
  async function loadConversationsForSelectedPage(
    load_more = false,
  ): Promise<void> {
    if (!selected_page_id.value) {
      conversation_records.value = []
      conversation_next_after.value = undefined
      has_more_conversations.value = false
      return
    }

    if (
      load_more &&
      (!has_more_conversations.value ||
        is_loading_more_conversations.value ||
        is_loading_conversations.value)
    )
      return

    const CURRENT_SEQ = (conversation_request_seq += 1)
    if (load_more) {
      is_loading_more_conversations.value = true
    } else {
      is_loading_conversations.value = true
      conversation_next_after.value = undefined
      has_more_conversations.value = false
    }

    try {
      if (session_state.value.is_demo_mode) {
        await new Promise(resolve =>
          window.setTimeout(resolve, DEMO_NETWORK_DELAY_MS),
        )
        if (CURRENT_SEQ !== conversation_request_seq) return
        const BASE_LIST =
          DEMO_CONVERSATIONS_BY_PAGE[selected_page_id.value] || []
        const NORM_SEARCH = normalizeVietnameseSearch(
          conversation_search_keyword.value,
        )
        conversation_records.value = BASE_LIST.filter(conv_entry => {
          if (
            conversation_filter_style.value === 'GROUP' &&
            !conv_entry.is_group
          )
            return false
          if (
            conversation_filter_style.value === 'INBOX' &&
            conv_entry.is_group
          )
            return false
          if (!NORM_SEARCH) return true
          return normalizeVietnameseSearch(
            `${conv_entry.client_name || ''} ${conv_entry.fb_client_id}`,
          ).includes(NORM_SEARCH)
        })
        has_more_conversations.value = false
        enrichSelectedTargetsFromConversations()
        return
      }

      const RESULT = await readConversations({
        target_page_id: selected_page_id.value,
        display_style: conversation_filter_style.value,
        search_keyword: conversation_search_keyword.value,
        skip: load_more ? conversation_records.value.length : 0,
        after: load_more ? conversation_next_after.value : undefined,
        limit: CONVERSATION_PAGE_LIMIT,
      })

      // Bỏ qua kết quả cũ nếu người dùng đã gõ từ khoá mới hoặc đổi bộ lọc nhanh hơn
      if (CURRENT_SEQ !== conversation_request_seq) return

      const RAW_ROWS: IConversationRecord[] = isArray(RESULT?.result)
        ? RESULT.result
        : values(RESULT?.conversation || {})

      const PREV_COUNT = conversation_records.value.length
      const MERGED_ROWS = load_more
        ? uniqBy([...conversation_records.value, ...RAW_ROWS], 'fb_client_id')
        : orderBy(
            uniqBy(RAW_ROWS, 'fb_client_id'),
            ['last_message_time'],
            ['desc'],
          )

      conversation_records.value = MERGED_ROWS
      conversation_next_after.value =
        isArray(RESULT?.after) && RESULT.after.length ? RESULT.after : undefined

      if (
        RAW_ROWS.length < CONVERSATION_PAGE_LIMIT ||
        (load_more && MERGED_ROWS.length === PREV_COUNT)
      ) {
        has_more_conversations.value = false
      } else if (typeof RESULT?.count === 'number') {
        has_more_conversations.value = MERGED_ROWS.length < RESULT.count
      } else {
        has_more_conversations.value =
          Boolean(conversation_next_after.value) ||
          RAW_ROWS.length >= CONVERSATION_PAGE_LIMIT
      }

      enrichSelectedTargetsFromConversations()
    } catch (e) {
      if (CURRENT_SEQ !== conversation_request_seq) return
      if (!load_more) conversation_records.value = []
      has_more_conversations.value = false
      showToast(
        e instanceof Error ? e.message : 'Không thể tải danh sách hội thoại',
        'error',
      )
    } finally {
      if (CURRENT_SEQ === conversation_request_seq) {
        is_loading_conversations.value = false
        is_loading_more_conversations.value = false
      }
    }
  }

  /** Tải thêm trang hội thoại / nhóm tiếp theo (dùng khi trang có trên 50 nhóm) */
  async function loadMoreConversations(): Promise<void> {
    await loadConversationsForSelectedPage(true)
  }

  /** Tải `update_token` của trang đích đang chọn */
  async function loadPageToken(): Promise<void> {
    const PAGE_ID = selected_page_id.value
    if (!PAGE_ID) {
      selected_page_update_token.value = ''
      return
    }

    is_loading_page_token.value = true
    try {
      if (session_state.value.is_demo_mode) {
        selected_page_update_token.value = `demo_update_token_${PAGE_ID}`
        return
      }

      const PAGE_SETTING_RESULT = await readPageSetting(PAGE_ID, false)
      selected_page_update_token.value = PAGE_SETTING_RESULT?.update_token || ''
    } catch (e) {
      selected_page_update_token.value = ''
    } finally {
      is_loading_page_token.value = false
    }
  }

  /** Tải toàn bộ dữ liệu ban đầu khi mở màn hình cấu hình */
  async function initialize(): Promise<void> {
    is_initializing.value = true
    init_error_message.value = ''

    try {
      if (session_state.value.is_demo_mode) {
        org_records.value = DEMO_ORGS
        page_records.value = DEMO_PAGES
        selected_org_id.value = DEMO_ORGS[0].org_id
        harness_secrets.value = [
          {
            name: 'ORG_MSG_TOKEN_688349558416282414',
            hosts: [RETION_HOSTS.PUBLIC_SEND_HOSTNAME],
          },
        ]
        matched_workflow_name.value = frame_state.value.workflow_name
        matched_tool_config.value = {
          name: frame_state.value.tool_name,
          is_active: true,
          kind: 'write',
          title: 'Gửi tin nhắn trong tổ chức',
          description:
            'Gửi thông báo đơn hàng hoặc đặt bàn vào nhóm chat nội bộ đã cấu hình.',
          request: {
            method: 'POST',
            url: TOOL_SEND_MESSAGE_ENDPOINT,
            headers: {
              'Content-Type': 'application/json',
              Authorization: '{{secret.ORG_MSG_TOKEN_688349558416282414}}',
            },
            body: {
              page_id: '688349558416282414',
              client_id: '5030376173276568940',
              is_group: true,
              message: { text: '{{args.message}}' },
            },
          },
        }
        hydrateFormFromTool(matched_tool_config.value)
        await Promise.all([
          loadPageToken(),
          loadConversationsForSelectedPage(),
        ])
        return
      }

      const AGENT_ID = session_state.value.agent_id
      const [AGENT_RES, PAGES_RES, ORGS_RES, SECRETS_RES] = await Promise.all([
        readPageSetting(AGENT_ID, true),
        getAvailablePages(),
        readOrganizations(),
        listHarnessSecrets(AGENT_ID).catch(() => [] as IHarnessSecretMeta[]),
      ])

      agent_setting.value = AGENT_RES
      org_records.value = isArray(ORGS_RES) ? ORGS_RES : []
      harness_secrets.value = isArray(SECRETS_RES) ? SECRETS_RES : []

      const RAW_PAGES = values(PAGES_RES || {}).filter(page_entry =>
        Boolean(page_entry?.fb_page_id),
      )

      // Gắn org_id cho từng trang để lọc chính xác theo tổ chức hiện tại
      let map_page_org: Record<string, string> = {}
      const ALL_PAGE_IDS = RAW_PAGES.map(page_entry => page_entry.fb_page_id)
      if (ALL_PAGE_IDS.length) {
        try {
          const LINK_RES = await readLinkOrg(ALL_PAGE_IDS)
          map_page_org = LINK_RES?.map_page_org || {}
        } catch (e) {
          map_page_org = {}
        }
      }

      page_records.value = orderBy(
        RAW_PAGES.map(page_entry => ({
          ...page_entry,
          org_id: map_page_org[page_entry.fb_page_id] || '',
        })),
        ['name'],
        ['asc'],
      )

      // Mặc định lọc về tổ chức của trang đang gắn agent (nếu xác định được)
      const CURRENT_SESSION_ORG = map_page_org[session_state.value.page_id]
      if (CURRENT_SESSION_ORG) selected_org_id.value = CURRENT_SESSION_ORG

      const LOCATED = locateToolInWorkflows(AGENT_RES?.ai_agent_workflow_configs)
      if (LOCATED) {
        matched_workflow_name.value = LOCATED.workflow_name
        matched_tool_config.value = LOCATED.tool_config
        hydrateFormFromTool(LOCATED.tool_config)
      }

      // Nếu tool đã gắn sẵn 1 trang thuộc org khác thì mở rộng org filter sang org đó
      if (selected_page_id.value) {
        const SAVED_PAGE_ORG = map_page_org[selected_page_id.value]
        if (SAVED_PAGE_ORG) selected_org_id.value = SAVED_PAGE_ORG
        await Promise.all([
          loadPageToken(),
          loadConversationsForSelectedPage(),
        ])
      }
    } catch (e) {
      init_error_message.value =
        e instanceof Error ? e.message : 'Không thể tải cấu hình công cụ'
    } finally {
      is_initializing.value = false
    }
  }

  /** Xử lý khi người dùng đổi sang Trang gửi tin khác */
  async function selectTargetPage(next_page_id: string): Promise<void> {
    if (next_page_id === selected_page_id.value) return
    selected_page_id.value = next_page_id
    selected_targets.value = []
    manual_auth_token.value = ''
    has_just_saved.value = false
    last_test_result.value = null
    await Promise.all([
      loadPageToken(),
      loadConversationsForSelectedPage(),
    ])
  }

  /** Bật/tắt chọn một hội thoại hoặc nhóm chat trong danh sách đích nhận */
  function toggleConversationTarget(conv_record: IConversationRecord): void {
    has_just_saved.value = false
    const EXISTING_INDEX = selected_targets.value.findIndex(
      target_entry => target_entry.client_id === conv_record.fb_client_id,
    )
    if (EXISTING_INDEX >= 0) {
      selected_targets.value = selected_targets.value.filter(
        target_entry => target_entry.client_id !== conv_record.fb_client_id,
      )
      return
    }

    if (selected_targets.value.length >= MAX_SELECTED_TARGETS) {
      showToast(t('conv_limit_exceeded_toast'), 'warning')
      return
    }

    const NEW_TARGET: ITargetDestination = {
      client_id: conv_record.fb_client_id,
      label:
        conv_record.client_name ||
        conv_record.client_origin_name ||
        conv_record.fb_client_id,
      is_group: Boolean(conv_record.is_group),
      purpose: '',
      last_message: conv_record.last_message,
    }
    selected_targets.value = [...selected_targets.value, NEW_TARGET]
  }

  /** Kiểm tra một hội thoại có đang nằm trong danh sách đã chọn hay không */
  function isConversationSelected(client_id: string): boolean {
    return selected_targets.value.some(
      target_entry => target_entry.client_id === client_id,
    )
  }

  /** Thêm thủ công 1 đích nhận bằng client_id (dự phòng khi hội thoại nằm sâu chưa tải tới) */
  function addManualTarget(): void {
    const CLEAN_ID = manual_client_id.value.trim()
    if (!CLEAN_ID) return
    if (isConversationSelected(CLEAN_ID)) {
      manual_client_id.value = ''
      return
    }
    if (selected_targets.value.length >= MAX_SELECTED_TARGETS) {
      showToast(t('conv_limit_exceeded_toast'), 'warning')
      return
    }
    selected_targets.value = [
      ...selected_targets.value,
      {
        client_id: CLEAN_ID,
        label: manual_client_label.value.trim() || CLEAN_ID,
        is_group: manual_client_is_group.value,
        purpose: '',
      },
    ]
    manual_client_id.value = ''
    manual_client_label.value = ''
  }

  /** Gỡ 1 đích nhận ra khỏi danh sách đã chọn */
  function removeSelectedTarget(client_id: string): void {
    selected_targets.value = selected_targets.value.filter(
      target_entry => target_entry.client_id !== client_id,
    )
  }

  /** Cập nhật mô tả quy tắc gửi tin cho 1 đích nhận */
  function updateTargetPurpose(client_id: string, next_purpose: string): void {
    selected_targets.value = selected_targets.value.map(target_entry =>
      target_entry.client_id === client_id
        ? { ...target_entry, purpose: next_purpose }
        : target_entry,
    )
  }

  /** Đồng bộ riêng khoá bí mật của trang đang chọn lên Agent Secret Store */
  async function syncSecretOnly(): Promise<boolean> {
    if (!selected_page_id.value) return false
    const TOKEN_VALUE = RESOLVED_TOKEN_SOURCE.value.token_value
    if (!TOKEN_VALUE) {
      showToast(t('toast_need_token'), 'warning')
      return false
    }

    const SECRET_NAME = buildSecretNameForPage(selected_page_id.value)
    is_syncing_token.value = true
    try {
      if (session_state.value.is_demo_mode) {
        await new Promise(resolve =>
          window.setTimeout(resolve, DEMO_NETWORK_DELAY_MS),
        )
        harness_secrets.value = uniqBy(
          [
            {
              name: SECRET_NAME,
              hosts: [RETION_HOSTS.PUBLIC_SEND_HOSTNAME],
              updated_at: Date.now(),
            },
            ...harness_secrets.value,
          ],
          'name',
        )
        existing_secret_name.value = SECRET_NAME
        showToast(t('toast_sync_success'), 'success')
        return true
      }

      const SAVED_META = await setHarnessSecret({
        agent_id: session_state.value.agent_id,
        secret_name: SECRET_NAME,
        secret_value: TOKEN_VALUE,
        allowed_hosts: [RETION_HOSTS.PUBLIC_SEND_HOSTNAME],
      })
      harness_secrets.value = uniqBy(
        [SAVED_META, ...harness_secrets.value],
        'name',
      )
      existing_secret_name.value = SECRET_NAME
      manual_auth_token.value = ''
      showToast(t('toast_sync_success'), 'success')
      return true
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : 'Đồng bộ khoá bí mật thất bại',
        'error',
      )
      return false
    } finally {
      is_syncing_token.value = false
    }
  }

  /** Lưu toàn bộ cấu hình: đồng bộ khoá bí mật trước, sau đó merge và lưu `ai_agent_workflow_configs` */
  async function saveConfiguration(): Promise<boolean> {
    save_error_message.value = ''

    if (!selected_page_id.value || !selected_targets.value.length) {
      save_error_message.value = t('toast_need_page_and_target')
      showToast(t('toast_need_page_and_target'), 'warning')
      return false
    }

    if (selected_targets.value.length > MAX_SELECTED_TARGETS) {
      save_error_message.value = t('conv_limit_exceeded_toast')
      showToast(t('conv_limit_exceeded_toast'), 'warning')
      return false
    }

    if (HAS_MIXED_ZALO_TARGET_TYPES.value) {
      save_error_message.value = t('conv_mixed_type_warning')
      showToast(t('conv_mixed_type_warning'), 'warning')
      return false
    }

    if (
      IS_MULTI_TARGET_MODE.value &&
      multi_target_mode.value === 'selective' &&
      selected_targets.value.some(target_entry => !target_entry.purpose.trim())
    ) {
      save_error_message.value = t('toast_need_purpose')
      showToast(t('toast_need_purpose'), 'warning')
      return false
    }

    if (RESOLVED_TOKEN_SOURCE.value.kind === 'missing') {
      save_error_message.value = t('toast_need_token')
      showToast(t('toast_need_token'), 'warning')
      return false
    }

    is_saving.value = true
    try {
      const TOKEN_TO_SYNC = RESOLVED_TOKEN_SOURCE.value.token_value
      const TARGET_SECRET = TARGET_SECRET_NAME.value

      if (session_state.value.is_demo_mode) {
        await new Promise(resolve =>
          window.setTimeout(resolve, DEMO_NETWORK_DELAY_MS),
        )
        matched_tool_config.value = cloneDeep(GENERATED_TOOL_PATCH.value)
        const DEMO_WF =
          matched_workflow_name.value || frame_state.value.workflow_name
        const DEMO_TOOL =
          matched_tool_config.value?.name || frame_state.value.tool_name
        const DEMO_COMPOSITE = DEMO_WF ? `${DEMO_WF}_${DEMO_TOOL}` : DEMO_TOOL
        const DEMO_MEMORY = buildNextAgentMemory({
          existing_memory: agent_setting.value?.ai_agent_memory,
          composite_tool_name: DEMO_COMPOSITE,
          active_composite_tool_names: [DEMO_COMPOSITE],
          is_enabled: true,
          resolved_storage: DEFAULT_SHORTTIME_MEMORY_STORAGE,
        })
        agent_setting.value = {
          ...(agent_setting.value || {}),
          ...(DEMO_MEMORY ? { ai_agent_memory: DEMO_MEMORY } : {}),
        }
        has_just_saved.value = true
        if (TOKEN_TO_SYNC) {
          harness_secrets.value = uniqBy(
            [
              {
                name: TARGET_SECRET,
                hosts: [RETION_HOSTS.PUBLIC_SEND_HOSTNAME],
              },
              ...harness_secrets.value,
            ],
            'name',
          )
          existing_secret_name.value = TARGET_SECRET
        }
        showToast(t('toast_save_success'), 'success')
        return true
      }

      const AGENT_ID = session_state.value.agent_id

      // Bước 1: Đồng bộ khoá bí mật trước khi cập nhật tool JSON để không bao giờ trỏ vào secret chưa tồn tại
      if (TOKEN_TO_SYNC) {
        const SAVED_META = await setHarnessSecret({
          agent_id: AGENT_ID,
          secret_name: TARGET_SECRET,
          secret_value: TOKEN_TO_SYNC,
          allowed_hosts: [RETION_HOSTS.PUBLIC_SEND_HOSTNAME],
        })
        harness_secrets.value = uniqBy(
          [SAVED_META, ...harness_secrets.value],
          'name',
        )
        existing_secret_name.value = TARGET_SECRET
        manual_auth_token.value = ''
      }

      // Bước 2: Đọc mới cấu hình agent ngay trước lúc ghi để tránh đè thay đổi của workflow/tool khác
      const FRESH_AGENT = await readPageSetting(AGENT_ID, true)
      const WORKFLOWS_CLONE = cloneDeep(
        FRESH_AGENT?.ai_agent_workflow_configs || [],
      )
      const TARGET_WF_NAME =
        matched_workflow_name.value || frame_state.value.workflow_name
      const TARGET_TOOL_NAME =
        matched_tool_config.value?.name || frame_state.value.tool_name

      let is_replaced = false
      let patched_tool_saved: IToolConfig | null = null
      for (const WORKFLOW_ENTRY of WORKFLOWS_CLONE) {
        if (TARGET_WF_NAME && WORKFLOW_ENTRY.name !== TARGET_WF_NAME) continue
        if (!isArray(WORKFLOW_ENTRY.tools)) continue
        const TOOL_INDEX = WORKFLOW_ENTRY.tools.findIndex(
          tool_entry => tool_entry.name === TARGET_TOOL_NAME,
        )
        if (TOOL_INDEX >= 0) {
          // Gộp trực tiếp lên bản tool mới đọc từ DB để không đè mất description/is_active vừa sửa ở ngoài
          patched_tool_saved = buildPatchedToolConfig(
            WORKFLOW_ENTRY.tools[TOOL_INDEX],
          )
          WORKFLOW_ENTRY.tools[TOOL_INDEX] = patched_tool_saved

          // Đồng bộ 1 dòng nhắc đối chiếu bộ nhớ vào workflow.instruction (không đè nội dung gốc của khách)
          const RAW_WF_INSTRUCTION =
            typeof WORKFLOW_ENTRY.instruction === 'string'
              ? WORKFLOW_ENTRY.instruction
              : ''
          const CLEAN_WF_INSTRUCTION = RAW_WF_INSTRUCTION.replace(
            DESCRIPTION_ANTI_DUP_BLOCK_REGEX,
            '',
          ).trim()
          const WF_COMPOSITE_NAME = WORKFLOW_ENTRY.name
            ? `${WORKFLOW_ENTRY.name}_${TARGET_TOOL_NAME}`
            : TARGET_TOOL_NAME
          WORKFLOW_ENTRY.instruction = [
            CLEAN_WF_INSTRUCTION,
            buildWorkflowAntiDupLine(WF_COMPOSITE_NAME),
          ]
            .filter(Boolean)
            .join('\n')

          is_replaced = true
          break
        }
      }

      if (!is_replaced || !patched_tool_saved) {
        save_error_message.value = t('status_tool_not_found')
        showToast(t('status_tool_not_found'), 'error')
        return false
      }

      // Bước 3: Luôn tự động bật/cập nhật Bộ nhớ chống gửi trùng trong cùng 1 lần lưu (không đè kho nhớ khác)
      const COMPOSITE_TOOL_NAME = TARGET_WF_NAME
        ? `${TARGET_WF_NAME}_${TARGET_TOOL_NAME}`
        : TARGET_TOOL_NAME
      let resolved_memory_storage: IMemoryStorageConfig =
        DEFAULT_SHORTTIME_MEMORY_STORAGE
      const EXISTING_ANTI_DUP = FRESH_AGENT?.ai_agent_memory?.stores?.find(
        store_entry => store_entry.name === ANTI_DUP_MEMORY_STORE_NAME,
      )
      const REUSED_STORAGE =
        (hasValidMemoryStorage(EXISTING_ANTI_DUP?.storage)
          ? EXISTING_ANTI_DUP?.storage
          : undefined) ||
        findShorttimeStorageInStores(FRESH_AGENT?.ai_agent_memory?.stores)
      if (REUSED_STORAGE) {
        resolved_memory_storage = REUSED_STORAGE
      } else {
        const DEFAULT_HARNESS_CFG = await readHarnessDefaultConfig()
        const DEFAULT_STORAGE = findShorttimeStorageInStores(
          DEFAULT_HARNESS_CFG?.ai_agent_memory?.stores,
        )
        if (DEFAULT_STORAGE) resolved_memory_storage = DEFAULT_STORAGE
      }

      const ACTIVE_COMPOSITE_NAMES = collectActiveOrgMsgCompositeNames(
        WORKFLOWS_CLONE,
        TARGET_TOOL_NAME,
      )
      const NEXT_AGENT_MEMORY = buildNextAgentMemory({
        existing_memory: FRESH_AGENT?.ai_agent_memory,
        composite_tool_name: COMPOSITE_TOOL_NAME,
        active_composite_tool_names: ACTIVE_COMPOSITE_NAMES,
        is_enabled: true,
        resolved_storage: resolved_memory_storage,
      })

      const UPDATED_AGENT = await updateAgentWorkflowConfigs(
        AGENT_ID,
        WORKFLOWS_CLONE,
        NEXT_AGENT_MEMORY,
      )
      agent_setting.value = UPDATED_AGENT
      matched_tool_config.value = cloneDeep(patched_tool_saved)
      has_just_saved.value = true

      // Báo trang cha RETION nạp lại ai_agent_workflow_configs mới từ DB để tránh ghi đè bản cũ trong RAM
      notifyParentToolConfigSaved({
        agent_id: AGENT_ID,
        workflow_name: TARGET_WF_NAME,
        tool_name: TARGET_TOOL_NAME,
      })

      showToast(
        TOKEN_TO_SYNC
          ? t('toast_save_success')
          : t('toast_save_no_token_success'),
        'success',
      )
      return true
    } catch (e) {
      const ERROR_TEXT =
        e instanceof Error ? e.message : 'Lưu cấu hình thất bại'
      save_error_message.value = ERROR_TEXT
      showToast(ERROR_TEXT, 'error')
      return false
    } finally {
      is_saving.value = false
    }
  }

  /** Gửi tin nhắn thử nghiệm tới 1 trong các đích đang chọn qua đúng endpoint production `n7_public` */
  async function executeTestSend(): Promise<void> {
    const TARGET_ENTRY =
      selected_targets.value.find(
        target_item => target_item.client_id === test_target_client_id.value,
      ) || selected_targets.value[0]

    if (!selected_page_id.value || !TARGET_ENTRY) {
      showToast(t('toast_need_page_and_target'), 'warning')
      return
    }

    const MESSAGE_CONTENT = test_message_text.value.trim()
    if (!MESSAGE_CONTENT) return

    const PREVIEW_TEXT = buildMessageTextTemplate()
      .replace(MESSAGE_PLACEHOLDER, MESSAGE_CONTENT)
      .replace(/\{\{ctx\.client_id\}\}/g, TARGET_ENTRY.client_id)
      .replace(
        /\{\{ctx\.page_id\}\}/g,
        session_state.value.page_id || selected_page_id.value,
      )
      .replace(
        /\{\{ctx\.org_id\}\}/g,
        SELECTED_PAGE.value?.org_id || 'demo_org_id',
      )

    const AUTH_TOKEN = RESOLVED_TOKEN_SOURCE.value.token_value
    if (!AUTH_TOKEN && !session_state.value.is_demo_mode) {
      showToast(t('toast_need_token'), 'warning')
      return
    }

    is_testing_send.value = true
    last_test_result.value = null
    try {
      if (session_state.value.is_demo_mode) {
        await new Promise(resolve =>
          window.setTimeout(resolve, DEMO_NETWORK_DELAY_MS),
        )
        last_test_result.value = {
          is_ok: true,
          http_status: 200,
          recipient_id: TARGET_ENTRY.client_id,
          message_id: `demo_msg_${Date.now()}`,
          sent_at: new Date().toLocaleTimeString(),
          raw_payload: {
            recipient_id: TARGET_ENTRY.client_id,
            message_id: `demo_msg_${Date.now()}`,
          },
        }
        return
      }

      const SEND_RESPONSE = await sendTestMessageViaPublicApi({
        target_page_id: selected_page_id.value,
        client_id: TARGET_ENTRY.client_id,
        is_group: TARGET_ENTRY.is_group,
        message_text: PREVIEW_TEXT,
        auth_token: AUTH_TOKEN,
      })

      last_test_result.value = {
        is_ok: true,
        http_status: 200,
        recipient_id: SEND_RESPONSE?.recipient_id || TARGET_ENTRY.client_id,
        message_id: SEND_RESPONSE?.message_id,
        sent_at: new Date().toLocaleTimeString(),
        raw_payload: SEND_RESPONSE,
      }
    } catch (e) {
      last_test_result.value = {
        is_ok: false,
        http_status: 403,
        error_message:
          e instanceof Error ? e.message : 'Gửi tin nhắn thử thất bại',
        sent_at: new Date().toLocaleTimeString(),
      }
    } finally {
      is_testing_send.value = false
    }
  }

  // Tự giữ đích kiểm thử luôn khớp với danh sách đích đang chọn
  watch(
    selected_targets,
    next_targets => {
      if (!next_targets.length) {
        test_target_client_id.value = ''
        return
      }
      const STILL_EXISTS = next_targets.some(
        target_entry => target_entry.client_id === test_target_client_id.value,
      )
      if (!STILL_EXISTS) test_target_client_id.value = next_targets[0].client_id
    },
    { immediate: true },
  )

  return {
    // Trạng thái tải
    is_initializing,
    is_loading_conversations,
    is_loading_more_conversations,
    has_more_conversations,
    is_loading_page_token,
    is_saving,
    is_syncing_token,
    is_testing_send,
    has_just_saved,
    save_error_message,
    init_error_message,

    // Dữ liệu danh mục
    org_records,
    page_records,
    conversation_records,
    harness_secrets,
    matched_workflow_name,
    matched_tool_config,

    // State biểu mẫu
    selected_org_id,
    page_search_keyword,
    selected_page_id,
    manual_auth_token,
    conversation_filter_style,
    conversation_search_keyword,
    selected_targets,
    multi_target_mode,
    append_client_id,
    append_chat_link,
    chat_link_template,
    manual_client_id,
    manual_client_label,
    manual_client_is_group,

    // State gửi thử
    is_test_panel_open,
    test_target_client_id,
    test_message_text,
    last_test_result,

    // Computed
    ALL_ORGS_FILTER,
    MAX_SELECTED_TARGETS,
    SELECTED_PAGE,
    FILTERED_PAGES,
    TARGET_SECRET_NAME,
    IS_SECRET_PRESENT_IN_AGENT,
    RESOLVED_TOKEN_SOURCE,
    IS_MULTI_TARGET_MODE,
    IS_TARGET_LIMIT_REACHED,
    SHOW_ANTI_LOOP_WARNING,
    HAS_MIXED_ZALO_TARGET_TYPES,
    CONFIG_STATUS,
    GENERATED_TOOL_PATCH,

    // Hành động
    initialize,
    selectTargetPage,
    loadConversationsForSelectedPage,
    loadMoreConversations,
    toggleConversationTarget,
    isConversationSelected,
    addManualTarget,
    removeSelectedTarget,
    updateTargetPurpose,
    syncSecretOnly,
    saveConfiguration,
    executeTestSend,
  }
}
