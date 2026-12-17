import { RETION_HOSTS, TOOL_SEND_MESSAGE_ENDPOINT } from '@/app/hosts'
import { retionRequest } from '@/api/http_client'
import type {
  ICurrentUserInfo,
  IHarnessSecretMeta,
  ILinkOrgResult,
  IMemoryConfig,
  IOrgInfo,
  IPageDetailEntry,
  IPageSetting,
  IPageSummary,
  IReadConversationResult,
  IWorkflowConfig,
} from '@/types/retion'

/**
 * Danh sách hàm gọi trực tiếp các API hiện có của RETION — không cần viết thêm Backend mới.
 */

/** Số hội thoại tối đa tải mỗi lượt (nhấn "Tải thêm" sẽ tải tiếp 5 hội thoại kế tiếp) */
export const CONVERSATION_PAGE_LIMIT = 5

/** Bộ lọc kiểu hiển thị hội thoại của n4_service */
export type ConversationDisplayStyle = 'GROUP' | 'ALL' | 'INBOX' | 'FRIEND'

/** Đọc cấu hình của một trang hoặc một trợ lý ảo (truyền `agent_id` vào `page_id`) */
export async function readPageSetting(
  target_page_id: string,
  use_harness_host = false,
): Promise<IPageSetting> {
  const BASE_HOST = use_harness_host
    ? RETION_HOSTS.HARNESS_SERVICE
    : RETION_HOSTS.N4_SERVICE
  return retionRequest<IPageSetting>({
    url: `${BASE_HOST}/app/page/read_page_setting`,
    body: { page_id: target_page_id },
  })
}

/** Cập nhật mảng `ai_agent_workflow_configs` (và tuỳ chọn `ai_agent_memory`) vào hồ sơ trợ lý ảo */
export async function updateAgentWorkflowConfigs(
  agent_id: string,
  workflow_configs: IWorkflowConfig[],
  agent_memory?: IMemoryConfig,
): Promise<IPageSetting> {
  const REQUEST_BODY: Record<string, unknown> = {
    page_id: agent_id,
    ai_agent_workflow_configs: workflow_configs,
  }
  if (agent_memory) REQUEST_BODY.ai_agent_memory = agent_memory

  return retionRequest<IPageSetting>({
    url: `${RETION_HOSTS.HARNESS_SERVICE}/app/page/update_page_setting`,
    body: REQUEST_BODY,
  })
}

/**
 * Đọc bản mẫu cấu hình mặc định từ RETION Harness để lấy endpoint `storage` bộ nhớ mới nhất.
 * WHY không throw lỗi cứng: nếu endpoint này tạm không phản hồi vẫn dùng fallback storage chuẩn.
 */
export async function readHarnessDefaultConfig(): Promise<{
  ai_agent_memory?: IMemoryConfig
} | null> {
  try {
    return await retionRequest<{ ai_agent_memory?: IMemoryConfig }>({
      url: `${RETION_HOSTS.HARNESS_LLM}/app/agent/harness_default_config`,
      body: {},
    })
  } catch (e) {
    return null
  }
}

/** Lấy danh sách tất cả trang khả dụng mà người dùng hiện tại có quyền truy cập */
export async function getAvailablePages(): Promise<Record<string, IPageSummary>> {
  return retionRequest<Record<string, IPageSummary>>({
    url: `${RETION_HOSTS.N4_SERVICE}/app/page/get_available_pages`,
    body: {},
  })
}

/** Đọc thông tin tài khoản đang đăng nhập để ghép trang Chat nội bộ (Chatwork) của tổ chức */
export async function readCurrentUser(): Promise<ICurrentUserInfo> {
  return retionRequest<ICurrentUserInfo>({
    url: `${RETION_HOSTS.N4_SERVICE}/app/chatbot_user/read_me_chatbot_user`,
    body: {},
  })
}

/**
 * Đảm bảo trang Chat nội bộ (`CHATWORK`, mã `<org_id>_<user_id>`) và quyền nhân viên
 * đã được khởi tạo trước khi tải danh sách hội thoại nội bộ.
 */
export async function ensureChatworkPage(org_id: string): Promise<IPageSummary> {
  return retionRequest<IPageSummary>({
    url: `${RETION_HOSTS.N4_SERVICE}/app/page/create_page_chatwork`,
    body: { org_id },
  })
}

/** Lấy danh sách các tổ chức mà người dùng tham gia (kèm org_secret_key nếu là ADMIN) */
export async function readOrganizations(): Promise<IOrgInfo[]> {
  return retionRequest<IOrgInfo[]>({
    url: `${RETION_HOSTS.BILLING}/app/organization/read_org`,
    body: {},
  })
}

/** Ánh xạ danh sách ID trang về tổ chức sở hữu tương ứng */
export async function readLinkOrg(page_ids: string[]): Promise<ILinkOrgResult> {
  return retionRequest<ILinkOrgResult>({
    url: `${RETION_HOSTS.BILLING}/app/organization/read_link_org`,
    body: { page_ids },
  })
}

/** Lấy chi tiết trang và danh sách nhân viên (`staff_list`) của một trang */
export async function getPageDetailsWithStaff(
  target_page_id: string,
  org_id: string,
): Promise<Record<string, IPageDetailEntry>> {
  return retionRequest<Record<string, IPageDetailEntry>>({
    url: `${RETION_HOSTS.N4_SERVICE}/app/page/get_pages_details`,
    body: {
      page_ids: [target_page_id],
      org_id,
    },
  })
}

/** Đọc danh sách nhóm chat hoặc hội thoại của một trang */
export async function readConversations(params: {
  target_page_id: string
  display_style: ConversationDisplayStyle
  platform_type?: string
  search_keyword?: string
  skip?: number
  after?: unknown[]
  limit?: number
}): Promise<IReadConversationResult> {
  const REQUEST_BODY: Record<string, unknown> = {
    page_id: [params.target_page_id],
    display_style: params.display_style,
    limit: params.limit ?? CONVERSATION_PAGE_LIMIT,
    skip: params.skip ?? 0,
    sort: 'last_message_time:desc',
  }
  if (params.platform_type) REQUEST_BODY.platform_type = params.platform_type
  const TRIMMED_SEARCH = params.search_keyword?.trim()
  if (TRIMMED_SEARCH) REQUEST_BODY.search = TRIMMED_SEARCH
  if (params.after?.length) REQUEST_BODY.after = params.after

  return retionRequest<IReadConversationResult>({
    url: `${RETION_HOSTS.N4_SERVICE}/app/conversation/read_conversation`,
    body: REQUEST_BODY,
  })
}

/** Lấy danh sách khoá bí mật hiện có của trợ lý ảo (chỉ trả metadata, không lộ giá trị) */
export async function listHarnessSecrets(
  agent_id: string,
): Promise<IHarnessSecretMeta[]> {
  return retionRequest<IHarnessSecretMeta[]>({
    url: `${RETION_HOSTS.HARNESS_LLM}/app/harness_secret/list`,
    body: { page_id: agent_id },
  })
}

/** Lưu hoặc cập nhật một khoá bí mật vào kho khoá bí mật của trợ lý ảo */
export async function setHarnessSecret(params: {
  agent_id: string
  secret_name: string
  secret_value: string
  allowed_hosts?: string[]
}): Promise<IHarnessSecretMeta> {
  return retionRequest<IHarnessSecretMeta>({
    url: `${RETION_HOSTS.HARNESS_LLM}/app/harness_secret/set`,
    body: {
      page_id: params.agent_id,
      name: params.secret_name,
      value: params.secret_value,
      hosts: params.allowed_hosts || [RETION_HOSTS.PUBLIC_SEND_HOSTNAME],
    },
  })
}

/**
 * Gửi một tin nhắn thử nghiệm trực tiếp qua đúng API production `n7_public` mà Agent sẽ dùng.
 * WHY gọi đúng endpoint này: kiểm tra đồng thời cả token xác thực lẫn đích nhận (page_id, client_id, is_group).
 */
export async function sendTestMessageViaPublicApi(params: {
  target_page_id: string
  client_id: string
  is_group: boolean
  staff_id?: string
  message_text: string
  auth_token: string
}): Promise<{ recipient_id?: string; message_id?: string }> {
  const REQUEST_BODY: Record<string, unknown> = {
    page_id: params.target_page_id,
    client_id: params.client_id,
    is_group: params.is_group,
    message: {
      text: params.message_text,
    },
  }
  if (params.staff_id) REQUEST_BODY.staff_id = params.staff_id

  return retionRequest<{ recipient_id?: string; message_id?: string }>({
    url: TOOL_SEND_MESSAGE_ENDPOINT,
    body: REQUEST_BODY,
    authorization_override: params.auth_token,
  })
}
