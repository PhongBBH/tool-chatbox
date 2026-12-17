<script setup lang="ts">
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Info,
  KeyRound,
  Link2,
  Loader2,
  MessageSquare,
  PauseCircle,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSession } from '@/app/session'
import PlatformIcon from '@/components/PlatformIcon.vue'
import { useSendOrgMessage } from '@/composables/use_send_org_message'
import { showToast } from '@/composables/use_toast'
import { useI18n } from '@/i18n/messages'
import type { ConversationDisplayStyle } from '@/api/retion_api'

const { session_state, frame_state, setLocale } = useSession()
const { t } = useI18n()

const SAVE_FLASH_DURATION_MS = 2_200
const SEARCH_DEBOUNCE_MS = 350
const SKELETON_CONVERSATION_ROWS = [1, 2, 3, 4]
/** Các nền tảng hỗ trợ gửi tin vào nhóm nội bộ được ưu tiên đưa lên đầu danh sách Bước 1 */
const GROUP_CAPABLE_PLATFORMS = new Set(['ZALO_PERSONAL', 'CHATWORK'])

const STORE = useSendOrgMessage()
const is_page_picker_open = ref(false)
const page_platform_filter = ref<'ALL' | 'GROUP_READY'>('ALL')
const is_org_dropdown_open = ref(false)
const org_search_keyword = ref('')
const org_dropdown_ref = ref<HTMLElement | null>(null)
const org_search_input_ref = ref<HTMLInputElement | null>(null)
const is_manual_id_open = ref(false)
const is_link_template_editor_open = ref(false)
const is_dev_json_open = ref(false)
const is_save_success_flash = ref(false)
const failed_avatar_urls = ref<Record<string, boolean>>({})
let save_flash_timer: number | undefined
let conv_search_debounce_timer: number | undefined
let skip_next_conv_search_watch = false

/** Bảng màu nền dịu dùng cho avatar chữ cái khi trang/nhóm chưa có ảnh đại diện */
const AVATAR_TINT_CLASSES = [
  'bg-sky-100 text-sky-700',
  'bg-indigo-100 text-indigo-700',
  'bg-emerald-100 text-emerald-700',
  'bg-violet-100 text-violet-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
]

/** Danh sách nhãn nền tảng dễ hiểu cho người dùng */
const PLATFORM_BADGE_MAP: Record<string, { label: string; badge_class: string }> = {
  ZALO_PERSONAL: {
    label: 'Zalo Cá nhân',
    badge_class: 'bg-sky-50 text-sky-700 border-sky-200/80',
  },
  ZALO_OA: {
    label: 'Zalo OA',
    badge_class: 'bg-blue-50 text-blue-700 border-blue-200/80',
  },
  FB_MESS: {
    label: 'Facebook',
    badge_class: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  },
  FB_INSTAGRAM: {
    label: 'Instagram',
    badge_class: 'bg-pink-50 text-pink-700 border-pink-200/80',
  },
  CHATWORK: {
    label: 'Chat nội bộ',
    badge_class: 'bg-rose-50 text-rose-700 border-rose-200/80',
  },
  TIKTOK: {
    label: 'TikTok',
    badge_class: 'bg-slate-100 text-slate-700 border-slate-200/80',
  },
}

/** Lấy nhãn hiển thị loại nền tảng của trang */
function getPlatformBadge(platform_type?: string) {
  if (!platform_type)
    return {
      label: 'Chatbox',
      badge_class: 'bg-slate-50 text-slate-600 border-slate-200/80',
    }
  return (
    PLATFORM_BADGE_MAP[platform_type] || {
      label: platform_type,
      badge_class: 'bg-slate-50 text-slate-600 border-slate-200/80',
    }
  )
}

/** Đánh dấu URL ảnh đại diện bị lỗi tải để chuyển sang avatar chữ cái */
function markAvatarFailed(avatar_url?: string): void {
  if (!avatar_url) return
  failed_avatar_urls.value = {
    ...failed_avatar_urls.value,
    [avatar_url]: true,
  }
}

/** Kiểm tra một URL ảnh đại diện có dùng được hay không */
function canShowAvatar(avatar_url?: string): boolean {
  return Boolean(avatar_url && !failed_avatar_urls.value[avatar_url])
}

/** Rút tối đa 2 chữ cái đầu từ tên hiển thị để vẽ avatar thay thế */
function getMonogram(raw_name?: string): string {
  const CLEAN_NAME = (raw_name || '').trim()
  if (!CLEAN_NAME) return '?'
  const WORDS = CLEAN_NAME.split(/\s+/).filter(Boolean)
  if (WORDS.length === 1) return WORDS[0].slice(0, 2).toUpperCase()
  return `${WORDS[0][0] || ''}${WORDS[WORDS.length - 1][0] || ''}`.toUpperCase()
}

/** Chọn màu nền pastel ổn định theo mã định danh trang hoặc nhóm */
function getAvatarTintClass(seed?: string): string {
  const CLEAN_SEED = seed || ''
  let hash_sum = 0
  for (let idx = 0; idx < CLEAN_SEED.length; idx += 1)
    hash_sum = (hash_sum * 31 + CLEAN_SEED.charCodeAt(idx)) % 997
  return AVATAR_TINT_CLASSES[hash_sum % AVATAR_TINT_CLASSES.length]
}

/** Bản đồ tra nhanh ảnh đại diện hội thoại theo client_id cho khu vực thẻ đã chọn */
const CONVERSATION_AVATAR_MAP = computed<Record<string, string>>(() => {
  const RESULT_MAP: Record<string, string> = {}
  for (const CONV_ENTRY of STORE.conversation_records.value) {
    if (CONV_ENTRY.client_avatar)
      RESULT_MAP[CONV_ENTRY.fb_client_id] = CONV_ENTRY.client_avatar
  }
  return RESULT_MAP
})

/** Cờ xác định bước 1 (chọn trang & có nguồn xác thực) đã hoàn thành hay chưa */
const IS_STEP1_DONE = computed(
  () =>
    Boolean(STORE.selected_page_id.value) &&
    STORE.RESOLVED_TOKEN_SOURCE.value.kind !== 'missing',
)

/** Cờ xác định bước 2 (chọn ít nhất 1 đích nhận) đã hoàn thành hay chưa */
const IS_STEP2_DONE = computed(() => STORE.selected_targets.value.length > 0)

/** Chuẩn hoá chữ không dấu tiếng Việt để tìm kiếm tổ chức nhanh */
function normalizeOrgSearch(raw_text: string): string {
  return raw_text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

/** Tên hiển thị của tổ chức đang được chọn ở Bước 1 */
const SELECTED_ORG_LABEL = computed(() => {
  if (STORE.selected_org_id.value === STORE.ALL_ORGS_FILTER)
    return t('org_all')
  const MATCH_ORG = STORE.org_records.value.find(
    org_entry => org_entry.org_id === STORE.selected_org_id.value,
  )
  return MATCH_ORG?.org_info?.org_name || STORE.selected_org_id.value
})

/** Danh sách tổ chức sau khi lọc theo từ khoá tìm kiếm không dấu */
const FILTERED_ORG_RECORDS = computed(() => {
  const NORM_KEYWORD = normalizeOrgSearch(org_search_keyword.value)
  if (!NORM_KEYWORD) return STORE.org_records.value
  return STORE.org_records.value.filter(org_entry => {
    const HAYSTACK = normalizeOrgSearch(
      `${org_entry.org_info?.org_name || ''} ${org_entry.org_id}`,
    )
    return HAYSTACK.includes(NORM_KEYWORD)
  })
})

/** Đóng/mở dropdown tìm kiếm tổ chức và tự focus vào ô tìm kiếm */
async function toggleOrgDropdown(): Promise<void> {
  is_org_dropdown_open.value = !is_org_dropdown_open.value
  if (is_org_dropdown_open.value) {
    org_search_keyword.value = ''
    await nextTick()
    org_search_input_ref.value?.focus()
  }
}

/** Chọn 1 tổ chức trong dropdown và đóng danh sách */
function selectOrgFilter(next_org_id: string): void {
  STORE.selected_org_id.value = next_org_id
  is_org_dropdown_open.value = false
  org_search_keyword.value = ''
}

/** Đóng dropdown tổ chức khi người dùng bấm ra ngoài */
function handleDocumentMouseDown(mouse_event: MouseEvent): void {
  if (!is_org_dropdown_open.value) return
  const TARGET_NODE = mouse_event.target as Node | null
  if (TARGET_NODE && org_dropdown_ref.value?.contains(TARGET_NODE)) return
  is_org_dropdown_open.value = false
}

/** Thứ tự ưu tiên nền tảng tại Bước 1 (Zalo Cá nhân -> Chatwork -> các kênh còn lại) */
function getPagePlatformSortRank(platform_type?: string): number {
  if (platform_type === 'ZALO_PERSONAL') return 0
  if (platform_type === 'CHATWORK') return 1
  return 2
}

/** Kiểm tra một trang có thuộc nhóm nền tảng hỗ trợ gửi tin vào nhóm nội bộ hay không */
function isGroupCapablePlatform(platform_type?: string): boolean {
  return Boolean(platform_type && GROUP_CAPABLE_PLATFORMS.has(platform_type))
}

/** Kiểm tra trong danh sách trang đã lọc có ít nhất 1 trang hỗ trợ gửi nhóm không */
const HAS_GROUP_CAPABLE_PAGES = computed(() =>
  STORE.FILTERED_PAGES.value.some(page_entry =>
    isGroupCapablePlatform(page_entry.type),
  ),
)

/** Danh sách trang hiển thị ở Bước 1: luôn ưu tiên Zalo Cá nhân & Chatwork lên đầu */
const SORTED_VISIBLE_PAGES = computed(() => {
  const SOURCE_PAGES =
    page_platform_filter.value === 'GROUP_READY'
      ? STORE.FILTERED_PAGES.value.filter(page_entry =>
          isGroupCapablePlatform(page_entry.type),
        )
      : STORE.FILTERED_PAGES.value

  return [...SOURCE_PAGES].sort((page_a, page_b) => {
    const RANK_DIFF =
      getPagePlatformSortRank(page_a.type) - getPagePlatformSortRank(page_b.type)
    if (RANK_DIFF !== 0) return RANK_DIFF
    return (page_a.name || page_a.fb_page_id).localeCompare(
      page_b.name || page_b.fb_page_id,
    )
  })
})

/** Cờ hiển thị ghi chú hữu ích khi đang chọn trang Chat nội bộ RETION (Chatwork) */
const IS_SELECTED_PAGE_CHATWORK = computed(
  () => STORE.SELECTED_PAGE.value?.type === 'CHATWORK',
)

/** Cờ cảnh báo nhẹ khi trang đang chọn không hỗ trợ gửi vào nhóm Zalo (vd WEBSITE, FB_MESS, ZALO_OA) */
const IS_SELECTED_PAGE_NON_GROUP = computed(() => {
  const SELECTED_TYPE = STORE.SELECTED_PAGE.value?.type
  return Boolean(
    STORE.selected_page_id.value &&
      SELECTED_TYPE &&
      !isGroupCapablePlatform(SELECTED_TYPE),
  )
})

/** Cờ hiển thị danh sách chọn trang ở bước 1 (tự thu gọn khi đã có trang được chọn) */
const SHOULD_SHOW_PAGE_PICKER = computed(
  () => !STORE.selected_page_id.value || is_page_picker_open.value,
)

/** Chuỗi link hội thoại mẫu dùng cho khung xem trước trực tiếp ở bước 3 */
const PREVIEW_CHAT_LINK = computed(() => {
  const SAMPLE_PAGE_ID =
    session_state.value.page_id ||
    STORE.selected_page_id.value ||
    '688349558416282414'
  return (STORE.chat_link_template.value || '')
    .trim()
    .replace(/\{\{ctx\.page_id\}\}/g, SAMPLE_PAGE_ID)
    .replace(/\{\{ctx\.client_id\}\}/g, '8780300047720658810')
    .replace(/\{\{ctx\.org_id\}\}/g, STORE.SELECTED_PAGE.value?.org_id || 'org_id')
})

/** Tóm tắt danh sách đích nhận hiển thị trên thanh tiêu đề khung xem trước Zalo */
const PREVIEW_TARGET_SUMMARY = computed(() => {
  if (!STORE.selected_targets.value.length) return t('preview_default_target')
  const NAMES = STORE.selected_targets.value
    .slice(0, 2)
    .map(target_entry => target_entry.label)
  const EXTRA_COUNT = STORE.selected_targets.value.length - NAMES.length
  return EXTRA_COUNT > 0
    ? `${NAMES.join(', ')} +${EXTRA_COUNT}`
    : NAMES.join(', ')
})

/** Giờ phút hiện tại dạng HH:MM hiển thị trên bong bóng xem trước */
const PREVIEW_TIME_TEXT = computed(() => {
  const NOW = new Date()
  const HOURS = String(NOW.getHours()).padStart(2, '0')
  const MINUTES = String(NOW.getMinutes()).padStart(2, '0')
  return `${HOURS}:${MINUTES}`
})

/** Nội dung mẫu trên bong bóng xem trước khớp với tình huống kích hoạt đang bật */
const PREVIEW_SAMPLE_TEXT = computed(() => {
  if (STORE.trigger_order_booking.value) return t('preview_sample_body')
  if (STORE.trigger_support_label.value) {
    const FIRST_TAG =
      STORE.support_label_names.value
        .split(/[,;]+/)
        .map(tag_text => tag_text.trim())
        .find(Boolean) || t('preview_sample_label_default_tag')
    return t('preview_sample_label').replace('{tag}', FIRST_TAG)
  }
  if (STORE.trigger_ai_stopped.value) return t('preview_sample_stop')
  return t('preview_sample_body')
})

/** Lưu cấu hình và bật hiệu ứng nút xanh "Đã lưu" trong 2.2 giây khi thành công */
async function handleSaveConfiguration(): Promise<void> {
  const IS_SAVED = await STORE.saveConfiguration()
  if (!IS_SAVED) return
  is_save_success_flash.value = true
  if (save_flash_timer) window.clearTimeout(save_flash_timer)
  save_flash_timer = window.setTimeout(() => {
    is_save_success_flash.value = false
  }, SAVE_FLASH_DURATION_MS)
}

/** Chọn trang gửi tin và tự thu gọn danh sách trang cho gọn giao diện */
async function handleSelectTargetPage(next_page_id: string): Promise<void> {
  is_page_picker_open.value = false
  await STORE.selectTargetPage(next_page_id)
}

/** Thực thi tìm kiếm hội thoại ngay lập tức (khi nhấn Enter hoặc xoá từ khoá) */
async function submitConversationSearchImmediate(): Promise<void> {
  if (conv_search_debounce_timer) window.clearTimeout(conv_search_debounce_timer)
  await STORE.loadConversationsForSelectedPage()
}

/** Xoá nhanh từ khoá tìm kiếm hội thoại và tải lại danh sách mặc định ngay */
async function clearConversationSearch(): Promise<void> {
  if (conv_search_debounce_timer) window.clearTimeout(conv_search_debounce_timer)
  skip_next_conv_search_watch = true
  STORE.conversation_search_keyword.value = ''
  await STORE.loadConversationsForSelectedPage()
}

// Tự động tìm kiếm nhóm / hội thoại sau 350ms khi người dùng ngừng gõ (không cần bấm Enter)
watch(
  () => STORE.conversation_search_keyword.value,
  () => {
    if (skip_next_conv_search_watch) {
      skip_next_conv_search_watch = false
      return
    }
    if (!STORE.selected_page_id.value || STORE.is_initializing.value) return
    if (conv_search_debounce_timer)
      window.clearTimeout(conv_search_debounce_timer)
    conv_search_debounce_timer = window.setTimeout(() => {
      void STORE.loadConversationsForSelectedPage()
    }, SEARCH_DEBOUNCE_MS)
  },
)

/** Đổi tab lọc hội thoại và tải lại danh sách */
async function changeConversationFilter(next_style: ConversationDisplayStyle) {
  if (STORE.conversation_filter_style.value === next_style) return
  STORE.conversation_filter_style.value = next_style
  await STORE.loadConversationsForSelectedPage()
}

/** Chuỗi JSON đẹp dùng cho chế độ nhà phát triển */
const PRETTY_TOOL_JSON = computed(() =>
  JSON.stringify(STORE.GENERATED_TOOL_PATCH.value, null, 2),
)

/** Sao chép JSON công cụ bằng Clipboard API (được RETION cấp allow="clipboard-write") */
async function copyGeneratedJson() {
  try {
    await navigator.clipboard.writeText(PRETTY_TOOL_JSON.value)
    showToast(t('dev_copied'), 'success')
  } catch (e) {
    showToast('Không thể sao chép vào clipboard', 'error')
  }
}

/** Định dạng thời gian tin nhắn gần nhất gọn nhẹ */
function formatRelativeTime(timestamp_ms?: number): string {
  if (!timestamp_ms) return ''
  const DIFF_MINUTES = Math.max(0, Math.floor((Date.now() - timestamp_ms) / 60_000))
  if (DIFF_MINUTES < 1) return 'Vừa xong'
  if (DIFF_MINUTES < 60) return `${DIFF_MINUTES}p`
  const DIFF_HOURS = Math.floor(DIFF_MINUTES / 60)
  if (DIFF_HOURS < 24) return `${DIFF_HOURS}g`
  return `${Math.floor(DIFF_HOURS / 24)}n`
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentMouseDown)
  void STORE.initialize()
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocumentMouseDown)
  if (save_flash_timer) window.clearTimeout(save_flash_timer)
  if (conv_search_debounce_timer)
    window.clearTimeout(conv_search_debounce_timer)
})
</script>

<template>
  <!-- Khung bao ngoài nền xám nhẹ tạo phân tách rõ với nền trắng màn hình Thiết lập riêng của RETION -->
  <div
    class="mx-auto w-full max-w-3xl space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3.5 text-sm text-slate-800 sm:p-4"
  >
    <!-- Dải thông báo chế độ xem trước cục bộ (?demo=1) -->
    <div
      v-if="session_state.is_demo_mode"
      class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-800"
    >
      <div class="flex items-center gap-2">
        <AlertTriangle class="h-4 w-4 shrink-0 text-amber-600" />
        <span>{{ t('demo_banner') }}</span>
      </div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="rounded-md px-2 py-0.5 text-[11px] font-semibold transition"
          :class="
            session_state.locale === 'vi'
              ? 'bg-amber-200/80 text-amber-950'
              : 'bg-white/80 text-amber-700 hover:bg-amber-100'
          "
          @click="setLocale('vi')"
        >
          VI
        </button>
        <button
          type="button"
          class="rounded-md px-2 py-0.5 text-[11px] font-semibold transition"
          :class="
            session_state.locale === 'en'
              ? 'bg-amber-200/80 text-amber-950'
              : 'bg-white/80 text-amber-700 hover:bg-amber-100'
          "
          @click="setLocale('en')"
        >
          EN
        </button>
      </div>
    </div>

    <!-- Thanh trạng thái tổng quan gọn mảnh (không lặp tiêu đề với màn hình ngoài RETION) -->
    <div
      v-if="!STORE.is_initializing.value"
      class="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-4 py-2.5 transition"
      :class="
        STORE.CONFIG_STATUS.value === 'ready'
          ? 'border-emerald-200/80 bg-emerald-50/50'
          : STORE.CONFIG_STATUS.value === 'missing_secret'
            ? 'border-amber-200/80 bg-amber-50/60'
            : STORE.CONFIG_STATUS.value === 'tool_not_found'
              ? 'border-rose-200/80 bg-rose-50/60'
              : 'border-slate-200/80 bg-slate-50/70'
      "
    >
      <div class="flex items-center gap-2">
        <span
          class="h-2 w-2 rounded-full"
          :class="
            STORE.CONFIG_STATUS.value === 'ready'
              ? 'bg-emerald-500 ring-4 ring-emerald-500/20'
              : STORE.CONFIG_STATUS.value === 'missing_secret'
                ? 'bg-amber-500 ring-4 ring-amber-500/20'
                : STORE.CONFIG_STATUS.value === 'tool_not_found'
                  ? 'bg-rose-500 ring-4 ring-rose-500/20'
                  : 'bg-slate-400 ring-4 ring-slate-400/20'
          "
        />
        <span
          class="text-xs font-semibold"
          :class="
            STORE.CONFIG_STATUS.value === 'ready'
              ? 'text-emerald-800'
              : STORE.CONFIG_STATUS.value === 'missing_secret'
                ? 'text-amber-800'
                : STORE.CONFIG_STATUS.value === 'tool_not_found'
                  ? 'text-rose-800'
                  : 'text-slate-700'
          "
        >
          {{
            STORE.CONFIG_STATUS.value === 'ready'
              ? t('status_ready')
              : STORE.CONFIG_STATUS.value === 'missing_secret'
                ? t('status_missing_secret')
                : STORE.CONFIG_STATUS.value === 'tool_not_found'
                  ? 'Tool not found'
                  : t('status_incomplete')
          }}
        </span>
      </div>

      <!-- Tóm tắt tuyến gửi nhanh: Trang -> Số nhóm -->
      <div
        v-if="STORE.selected_page_id.value"
        class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/80 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-sm"
      >
        <span class="max-w-[150px] truncate font-semibold text-slate-900">
          {{ STORE.SELECTED_PAGE.value?.name || STORE.selected_page_id.value }}
        </span>
        <ArrowRight class="h-3 w-3 shrink-0 text-slate-400" />
        <span class="shrink-0 tabular-nums text-blue-700 font-semibold">
          {{ STORE.selected_targets.value.length }} {{ t('summary_target_unit') }}
        </span>
      </div>
    </div>

    <!-- Lỗi tải ban đầu -->
    <div
      v-if="STORE.init_error_message.value"
      class="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700"
    >
      <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0" />
      <div class="space-y-1">
        <p class="font-medium">{{ STORE.init_error_message.value }}</p>
        <button
          type="button"
          class="inline-flex items-center gap-1 font-semibold underline hover:text-rose-900"
          @click="STORE.initialize()"
        >
          <RefreshCw class="h-3 w-3" />
          {{ t('conv_reload') }}
        </button>
      </div>
    </div>

    <!-- Cảnh báo không tìm thấy tool trong workflow -->
    <div
      v-if="
        !STORE.is_initializing.value &&
        STORE.CONFIG_STATUS.value === 'tool_not_found'
      "
      class="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700"
    >
      <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        {{ t('status_tool_not_found') }}
        <code class="ml-1 rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[11px]">
          {{ frame_state.workflow_name }}/{{ frame_state.tool_name }}
        </code>
      </span>
    </div>

    <!-- Khung xương loading (Skeleton) khi đang tải ban đầu -->
    <div v-if="STORE.is_initializing.value" class="space-y-3.5 animate-pulse">
      <div
        class="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3"
      >
        <div class="flex items-center gap-2.5">
          <div class="h-2.5 w-2.5 rounded-full bg-slate-200" />
          <div class="h-3 w-32 rounded-full bg-slate-200" />
        </div>
        <div class="h-5 w-28 rounded-full bg-slate-200" />
      </div>

      <div class="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3.5">
        <div class="flex items-center gap-3">
          <div class="h-6 w-6 rounded-full bg-slate-200" />
          <div class="space-y-1.5">
            <div class="h-3.5 w-28 rounded-full bg-slate-200" />
            <div class="h-2.5 w-60 rounded-full bg-slate-100" />
          </div>
        </div>
        <div class="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-full bg-slate-200" />
            <div class="space-y-2">
              <div class="h-3.5 w-36 rounded-full bg-slate-200" />
              <div class="h-2.5 w-24 rounded-full bg-slate-100" />
            </div>
          </div>
          <div class="h-7 w-16 rounded-lg bg-slate-200" />
        </div>
      </div>

      <div class="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
        <div class="flex items-center gap-3">
          <div class="h-6 w-6 rounded-full bg-slate-200" />
          <div class="space-y-1.5">
            <div class="h-3.5 w-40 rounded-full bg-slate-200" />
            <div class="h-2.5 w-72 rounded-full bg-slate-100" />
          </div>
        </div>
        <div class="space-y-2 rounded-xl border border-slate-100 p-3">
          <div
            v-for="row_idx in SKELETON_CONVERSATION_ROWS"
            :key="row_idx"
            class="flex items-center justify-between py-1.5"
          >
            <div class="flex items-center gap-2.5">
              <div class="h-4 w-4 rounded bg-slate-200" />
              <div class="h-8 w-8 rounded-full bg-slate-200" />
              <div class="space-y-1.5">
                <div class="h-3 w-32 rounded-full bg-slate-200" />
                <div class="h-2.5 w-44 rounded-full bg-slate-100" />
              </div>
            </div>
            <div class="h-2.5 w-8 rounded-full bg-slate-100" />
          </div>
        </div>
      </div>
    </div>

    <template v-else>
      <!-- BƯỚC 1: TRANG GỬI TIN -->
      <section
        class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-start gap-3">
            <span
              class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition"
              :class="
                IS_STEP1_DONE
                  ? 'bg-emerald-500 text-white'
                  : 'bg-blue-600 text-white'
              "
            >
              <Check v-if="IS_STEP1_DONE" class="h-3.5 w-3.5" />
              <span v-else>1</span>
            </span>
            <div>
              <h2 class="text-sm font-semibold tracking-tight text-slate-900">
                {{ t('step1_title').replace(/^1\.\s*/, '') }}
              </h2>
              <p class="mt-0.5 text-xs leading-relaxed text-slate-500">
                {{ t('step1_desc') }}
              </p>
            </div>
          </div>

          <button
            v-if="STORE.selected_page_id.value && is_page_picker_open"
            type="button"
            class="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            @click="is_page_picker_open = false"
          >
            {{ t('page_collapse_btn') }}
          </button>
        </div>

        <!-- Thẻ tóm tắt trang đã chọn (hiển thị gọn khi đã chọn xong trang) -->
        <div
          v-if="STORE.selected_page_id.value && !SHOULD_SHOW_PAGE_PICKER"
          class="mt-3.5 flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 transition hover:border-slate-300/80"
        >
          <div class="flex min-w-0 items-center gap-3">
            <div class="relative shrink-0">
              <img
                v-if="canShowAvatar(STORE.SELECTED_PAGE.value?.avatar)"
                :src="STORE.SELECTED_PAGE.value?.avatar"
                :alt="STORE.SELECTED_PAGE.value?.name || STORE.selected_page_id.value"
                class="h-10 w-10 rounded-full border border-white object-cover shadow-sm"
                @error="markAvatarFailed(STORE.SELECTED_PAGE.value?.avatar)"
              />
              <span
                v-else
                class="flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold shadow-sm"
                :class="getAvatarTintClass(STORE.selected_page_id.value)"
              >
                {{ getMonogram(STORE.SELECTED_PAGE.value?.name || STORE.selected_page_id.value) }}
              </span>
              <span
                class="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ring-slate-200/80"
              >
                <PlatformIcon
                  :platform="STORE.SELECTED_PAGE.value?.type"
                  size_class="h-3 w-3"
                />
              </span>
            </div>

            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="truncate text-sm font-semibold text-slate-900">
                  {{ STORE.SELECTED_PAGE.value?.name || STORE.selected_page_id.value }}
                </span>
                <span
                  class="inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium"
                  :class="getPlatformBadge(STORE.SELECTED_PAGE.value?.type).badge_class"
                >
                  <PlatformIcon
                    :platform="STORE.SELECTED_PAGE.value?.type"
                    size_class="h-3 w-3"
                  />
                  {{ getPlatformBadge(STORE.SELECTED_PAGE.value?.type).label }}
                </span>
              </div>

              <!-- Dòng trạng thái xác thực gọn thân thiện -->
              <div class="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  v-if="STORE.is_loading_page_token.value"
                  class="inline-flex items-center gap-1 text-slate-500"
                >
                  <Loader2 class="h-3 w-3 animate-spin text-blue-600" />
                  {{ t('token_checking_short') }}
                </span>
                <span
                  v-else-if="STORE.RESOLVED_TOKEN_SOURCE.value.kind !== 'missing'"
                  class="inline-flex items-center gap-1 font-medium text-emerald-700"
                >
                  <CheckCircle2 class="h-3 w-3 text-emerald-500" />
                  {{ t('token_ready_short') }}
                </span>
                <span
                  v-else
                  class="inline-flex items-center gap-1 font-medium text-amber-700"
                >
                  <AlertTriangle class="h-3 w-3 text-amber-500" />
                  {{ t('status_secret_missing') }}
                </span>

                <code
                  v-if="frame_state.dev_mode"
                  class="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                >
                  {{ STORE.TARGET_SECRET_NAME.value }}
                </code>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"
            @click="is_page_picker_open = true"
          >
            {{ t('page_change_btn') }}
          </button>
        </div>

        <!-- Bộ chọn danh sách trang (mở khi chưa chọn hoặc bấm "Đổi trang") -->
        <div v-if="SHOULD_SHOW_PAGE_PICKER" class="mt-3.5 space-y-3">
          <div class="grid gap-2.5 sm:grid-cols-2">
            <!-- Bộ lọc tổ chức có ô tìm kiếm không dấu -->
            <div ref="org_dropdown_ref" class="relative">
              <label class="mb-1 block text-[11px] font-medium text-slate-500">
                {{ t('org_label') }}
              </label>
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 rounded-xl border bg-slate-50/50 py-2 pl-3 pr-2.5 text-left text-xs font-medium text-slate-800 transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                :class="
                  is_org_dropdown_open
                    ? 'border-blue-500 bg-white ring-2 ring-blue-500/15'
                    : 'border-slate-200'
                "
                @click="toggleOrgDropdown()"
              >
                <span class="flex min-w-0 items-center gap-1.5">
                  <Building2 class="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span class="truncate">{{ SELECTED_ORG_LABEL }}</span>
                </span>
                <ChevronDown
                  class="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150"
                  :class="{ 'rotate-180 text-blue-600': is_org_dropdown_open }"
                />
              </button>

              <Transition name="fade-slide">
                <div
                  v-if="is_org_dropdown_open"
                  class="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                  @keydown.esc="is_org_dropdown_open = false"
                >
                  <!-- Ô nhập tìm kiếm tổ chức -->
                  <div class="border-b border-slate-100 p-2">
                    <div class="relative">
                      <Search
                        class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        ref="org_search_input_ref"
                        v-model="org_search_keyword"
                        type="text"
                        :placeholder="t('org_search_placeholder')"
                        class="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                      <button
                        v-if="org_search_keyword"
                        type="button"
                        class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        @click="org_search_keyword = ''"
                      >
                        <X class="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <!-- Danh sách tổ chức khớp tìm kiếm -->
                  <div class="thin-scrollbar max-h-48 overflow-y-auto py-1">
                    <button
                      v-if="!org_search_keyword.trim()"
                      type="button"
                      class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-slate-50"
                      :class="
                        STORE.selected_org_id.value === STORE.ALL_ORGS_FILTER
                          ? 'bg-blue-50/70 font-semibold text-blue-700'
                          : 'text-slate-700'
                      "
                      @click="selectOrgFilter(STORE.ALL_ORGS_FILTER)"
                    >
                      <span class="truncate">{{ t('org_all') }}</span>
                      <Check
                        v-if="STORE.selected_org_id.value === STORE.ALL_ORGS_FILTER"
                        class="h-3.5 w-3.5 shrink-0 text-blue-600"
                      />
                    </button>

                    <div
                      v-if="!FILTERED_ORG_RECORDS.length"
                      class="px-3 py-4 text-center text-xs text-slate-400"
                    >
                      {{ t('org_empty') }}
                    </div>

                    <button
                      v-for="org_entry in FILTERED_ORG_RECORDS"
                      :key="org_entry.org_id"
                      type="button"
                      class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-slate-50"
                      :class="
                        STORE.selected_org_id.value === org_entry.org_id
                          ? 'bg-blue-50/70 font-semibold text-blue-700'
                          : 'text-slate-700'
                      "
                      @click="selectOrgFilter(org_entry.org_id)"
                    >
                      <div class="flex min-w-0 items-center gap-2">
                        <img
                          v-if="canShowAvatar(org_entry.org_info?.org_avatar)"
                          :src="org_entry.org_info?.org_avatar"
                          :alt="org_entry.org_info?.org_name || org_entry.org_id"
                          class="h-5 w-5 shrink-0 rounded-full object-cover"
                          @error="markAvatarFailed(org_entry.org_info?.org_avatar)"
                        />
                        <span
                          v-else
                          class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold"
                          :class="getAvatarTintClass(org_entry.org_id)"
                        >
                          {{ getMonogram(org_entry.org_info?.org_name || org_entry.org_id) }}
                        </span>
                        <span class="truncate">
                          {{ org_entry.org_info?.org_name || org_entry.org_id }}
                        </span>
                      </div>
                      <Check
                        v-if="STORE.selected_org_id.value === org_entry.org_id"
                        class="h-3.5 w-3.5 shrink-0 text-blue-600"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- Tìm kiếm nhanh trang -->
            <div>
              <label class="mb-1 block text-[11px] font-medium text-slate-500">
                {{ t('page_label') }}
              </label>
              <div class="relative">
                <Search
                  class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                />
                <input
                  v-model="STORE.page_search_keyword.value"
                  type="text"
                  :placeholder="t('page_search_placeholder')"
                  class="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
              </div>
            </div>
          </div>

          <!-- Nút lọc nhanh các trang hỗ trợ gửi nhóm (Zalo Cá nhân / Chatwork) -->
          <div
            v-if="HAS_GROUP_CAPABLE_PAGES"
            class="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              class="rounded-full border px-2.5 py-1 text-[11px] font-medium transition"
              :class="
                page_platform_filter === 'ALL'
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              "
              @click="page_platform_filter = 'ALL'"
            >
              {{ t('page_filter_all') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition"
              :class="
                page_platform_filter === 'GROUP_READY'
                  ? 'border-sky-500 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              "
              @click="page_platform_filter = 'GROUP_READY'"
            >
              <PlatformIcon platform="ZALO_PERSONAL" size_class="h-3 w-3" />
              {{ t('page_filter_group_ready') }}
            </button>
          </div>

          <!-- Danh sách trang cuộn gọn có avatar thật (ưu tiên Zalo Cá nhân & Chatwork lên đầu) -->
          <div
            class="thin-scrollbar max-h-52 overflow-y-auto rounded-xl border border-slate-200/80 bg-white divide-y divide-slate-100"
          >
            <div
              v-if="!SORTED_VISIBLE_PAGES.length"
              class="px-3 py-6 text-center text-xs text-slate-400"
            >
              {{ t('page_empty') }}
            </div>
            <button
              v-for="page_entry in SORTED_VISIBLE_PAGES"
              :key="page_entry.fb_page_id"
              type="button"
              class="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition"
              :class="
                STORE.selected_page_id.value === page_entry.fb_page_id
                  ? 'bg-blue-50/70'
                  : 'bg-white hover:bg-slate-50/80'
              "
              @click="handleSelectTargetPage(page_entry.fb_page_id)"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <img
                  v-if="canShowAvatar(page_entry.avatar)"
                  :src="page_entry.avatar"
                  :alt="page_entry.name || page_entry.fb_page_id"
                  class="h-8 w-8 shrink-0 rounded-full border border-slate-200/70 object-cover"
                  @error="markAvatarFailed(page_entry.avatar)"
                />
                <span
                  v-else
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                  :class="getAvatarTintClass(page_entry.fb_page_id)"
                >
                  {{ getMonogram(page_entry.name || page_entry.fb_page_id) }}
                </span>

                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate text-xs font-semibold text-slate-900">
                      {{ page_entry.name || page_entry.fb_page_id }}
                    </span>
                    <span
                      v-if="isGroupCapablePlatform(page_entry.type)"
                      class="hidden shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 sm:inline"
                    >
                      {{ t('page_group_recommended') }}
                    </span>
                    <span
                      v-if="page_entry.is_disconnected"
                      class="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700"
                    >
                      {{ t('page_disconnected') }}
                    </span>
                  </div>
                  <p
                    v-if="frame_state.dev_mode"
                    class="truncate font-mono text-[10px] text-slate-400"
                  >
                    ID: {{ page_entry.fb_page_id }}
                  </p>
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <span
                  class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium"
                  :class="getPlatformBadge(page_entry.type).badge_class"
                >
                  <PlatformIcon :platform="page_entry.type" size_class="h-3 w-3" />
                  {{ getPlatformBadge(page_entry.type).label }}
                </span>
                <span
                  v-if="STORE.selected_page_id.value === page_entry.fb_page_id"
                  class="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white"
                >
                  <Check class="h-2.5 w-2.5" />
                </span>
              </div>
            </button>
          </div>
        </div>

        <!-- Ghi chú nhẹ khi đang chọn kênh Chat nội bộ RETION (Chatwork) -->
        <div
          v-if="IS_SELECTED_PAGE_CHATWORK"
          class="mt-3 flex items-start gap-2 rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2 text-xs text-rose-900"
        >
          <Info class="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
          <span class="leading-relaxed">{{ t('page_chatwork_notice') }}</span>
        </div>

        <!-- Nhắc nhẹ khi người dùng chọn kênh không hỗ trợ gửi nhóm (vd WEBSITE, Facebook, Zalo OA) -->
        <div
          v-if="IS_SELECTED_PAGE_NON_GROUP"
          class="mt-3 flex items-start gap-2 rounded-xl border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs text-sky-900"
        >
          <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
          <span class="leading-relaxed">{{ t('page_non_group_notice') }}</span>
        </div>

        <!-- Ô nhập token thủ công: chỉ hiện khi thiếu token hoặc người dùng đang dán tay -->
        <div
          v-if="
            STORE.selected_page_id.value &&
            !STORE.is_loading_page_token.value &&
            (STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'missing' ||
              STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual')
          "
          class="mt-3 space-y-2 rounded-xl border p-3 text-xs"
          :class="
            STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200 bg-amber-50/80 text-amber-900'
          "
        >
          <div class="flex items-start gap-2">
            <KeyRound
              v-if="STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'"
              class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
            />
            <AlertTriangle
              v-else
              class="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            />
            <span class="leading-relaxed">
              {{
                STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'
                  ? t('manual_token_label')
                  : t('token_badge_missing')
              }}
            </span>
          </div>
          <input
            v-model="STORE.manual_auth_token.value"
            type="password"
            autocomplete="off"
            :placeholder="t('manual_token_placeholder')"
            class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />
        </div>
      </section>

      <!-- BƯỚC 2: CHỌN 1 HOẶC NHIỀU NHÓM / HỘI THOẠI NHẬN TIN -->
      <section
        class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div class="mb-3.5 flex flex-wrap items-start justify-between gap-2">
          <div class="flex items-start gap-3">
            <span
              class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition"
              :class="
                IS_STEP2_DONE
                  ? 'bg-emerald-500 text-white'
                  : STORE.selected_page_id.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 text-slate-500'
              "
            >
              <Check v-if="IS_STEP2_DONE" class="h-3.5 w-3.5" />
              <span v-else>2</span>
            </span>
            <div>
              <h2 class="text-sm font-semibold tracking-tight text-slate-900">
                {{ t('step2_title').replace(/^2\.\s*/, '') }}
              </h2>
              <p class="mt-0.5 text-xs leading-relaxed text-slate-500">
                {{ t('step2_desc') }}
              </p>
            </div>
          </div>

          <span
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums"
            :class="
              STORE.IS_TARGET_LIMIT_REACHED.value
                ? 'bg-amber-100 text-amber-800'
                : STORE.selected_targets.value.length > 0
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200/80'
                  : 'bg-slate-100 text-slate-500'
            "
          >
            {{ STORE.selected_targets.value.length }} / {{ STORE.MAX_SELECTED_TARGETS }}
          </span>
        </div>

        <!-- Các cảnh báo quan trọng -->
        <div
          v-if="STORE.IS_TARGET_LIMIT_REACHED.value"
          class="mb-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800"
        >
          <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{{ t('conv_limit_reached_banner') }}</span>
        </div>

        <div
          v-if="STORE.SHOW_ANTI_LOOP_WARNING.value"
          class="mb-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800"
        >
          <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{{ t('conv_anti_loop_warning') }}</span>
        </div>

        <div
          v-if="STORE.HAS_MIXED_ZALO_TARGET_TYPES.value"
          class="mb-3 flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <ShieldAlert class="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
          <span>{{ t('conv_mixed_type_warning') }}</span>
        </div>

        <div
          v-if="!STORE.selected_page_id.value"
          class="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-7 text-center text-xs text-slate-400"
        >
          {{ t('conv_select_page_first') }}
        </div>

        <template v-else>
          <!-- Thanh lọc và tìm kiếm hội thoại -->
          <div class="flex flex-wrap items-center gap-2">
            <div
              class="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 text-xs"
            >
              <button
                type="button"
                class="rounded-lg px-2.5 py-1 font-medium transition"
                :class="
                  STORE.conversation_filter_style.value === 'GROUP'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                "
                @click="changeConversationFilter('GROUP')"
              >
                {{ t('filter_group') }}
              </button>
              <button
                type="button"
                class="rounded-lg px-2.5 py-1 font-medium transition"
                :class="
                  STORE.conversation_filter_style.value === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                "
                @click="changeConversationFilter('ALL')"
              >
                {{ t('filter_all') }}
              </button>
              <button
                type="button"
                class="rounded-lg px-2.5 py-1 font-medium transition"
                :class="
                  STORE.conversation_filter_style.value === 'INBOX'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                "
                @click="changeConversationFilter('INBOX')"
              >
                {{ t('filter_inbox') }}
              </button>
            </div>

            <form
              class="relative min-w-[180px] flex-1"
              @submit.prevent="submitConversationSearchImmediate()"
            >
              <Search
                class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              />
              <input
                v-model="STORE.conversation_search_keyword.value"
                type="text"
                :placeholder="t('conv_search_placeholder')"
                class="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-1.5 pl-8 pr-8 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
              <button
                v-if="STORE.conversation_search_keyword.value"
                type="button"
                class="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                @click="clearConversationSearch()"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            </form>

            <button
              type="button"
              :disabled="STORE.is_loading_conversations.value"
              class="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
              @click="STORE.loadConversationsForSelectedPage()"
            >
              <RefreshCw
                class="h-3.5 w-3.5"
                :class="{ 'animate-spin': STORE.is_loading_conversations.value }"
              />
              {{ t('conv_reload') }}
            </button>
          </div>

          <!-- Danh sách nhóm / hội thoại có avatar thật -->
          <div
            class="thin-scrollbar mt-3 max-h-60 overflow-y-auto rounded-xl border border-slate-200/80 divide-y divide-slate-100"
          >
            <div
              v-if="STORE.is_loading_conversations.value"
              class="animate-pulse divide-y divide-slate-100"
            >
              <div
                v-for="row_idx in SKELETON_CONVERSATION_ROWS"
                :key="row_idx"
                class="flex items-center justify-between gap-3 px-3 py-2.5"
              >
                <div class="flex items-center gap-2.5">
                  <div class="h-4 w-4 rounded-md bg-slate-200" />
                  <div class="h-8 w-8 rounded-full bg-slate-200" />
                  <div class="space-y-1.5">
                    <div class="h-3 w-36 rounded-full bg-slate-200" />
                    <div class="h-2.5 w-48 rounded-full bg-slate-100" />
                  </div>
                </div>
                <div class="h-2.5 w-8 rounded-full bg-slate-100" />
              </div>
            </div>

            <div
              v-else-if="!STORE.conversation_records.value.length"
              class="px-3 py-8 text-center text-xs text-slate-400"
            >
              {{ t('conv_empty') }}
            </div>

            <template v-else>
              <button
                v-for="conv_entry in STORE.conversation_records.value"
                :key="conv_entry.fb_client_id"
                type="button"
                class="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition"
                :class="
                  STORE.isConversationSelected(conv_entry.fb_client_id)
                    ? 'bg-blue-50/70'
                    : STORE.IS_TARGET_LIMIT_REACHED.value
                      ? 'cursor-not-allowed bg-white opacity-45'
                      : 'bg-white hover:bg-slate-50/80'
                "
                @click="STORE.toggleConversationTarget(conv_entry)"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span
                    class="flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition"
                    :class="
                      STORE.isConversationSelected(conv_entry.fb_client_id)
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white'
                    "
                  >
                    <Check
                      v-if="STORE.isConversationSelected(conv_entry.fb_client_id)"
                      class="h-3 w-3"
                    />
                  </span>

                  <img
                    v-if="canShowAvatar(conv_entry.client_avatar)"
                    :src="conv_entry.client_avatar"
                    :alt="conv_entry.client_name || conv_entry.fb_client_id"
                    class="h-8 w-8 shrink-0 rounded-full border border-slate-200/70 object-cover"
                    @error="markAvatarFailed(conv_entry.client_avatar)"
                  />
                  <span
                    v-else
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                    :class="getAvatarTintClass(conv_entry.fb_client_id)"
                  >
                    {{
                      getMonogram(
                        conv_entry.client_name ||
                          conv_entry.client_origin_name ||
                          conv_entry.fb_client_id,
                      )
                    }}
                  </span>

                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="truncate text-xs font-semibold text-slate-900">
                        {{
                          conv_entry.client_name ||
                          conv_entry.client_origin_name ||
                          conv_entry.fb_client_id
                        }}
                      </span>
                      <span
                        class="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                        :class="
                          conv_entry.is_group
                            ? 'bg-sky-100/80 text-sky-700'
                            : 'bg-slate-100 text-slate-600'
                        "
                      >
                        {{
                          conv_entry.is_group
                            ? t('conv_badge_group')
                            : t('conv_badge_direct')
                        }}
                      </span>
                    </div>
                    <p
                      v-if="conv_entry.last_message"
                      class="mt-0.5 truncate text-[11px] text-slate-500"
                    >
                      {{ conv_entry.last_message }}
                    </p>
                    <p
                      v-if="frame_state.dev_mode"
                      class="mt-0.5 font-mono text-[10px] text-slate-400"
                    >
                      client_id: {{ conv_entry.fb_client_id }}
                    </p>
                  </div>
                </div>

                <span
                  v-if="conv_entry.last_message_time"
                  class="shrink-0 text-[11px] tabular-nums text-slate-400"
                >
                  {{ formatRelativeTime(conv_entry.last_message_time) }}
                </span>
              </button>

              <!-- Nút tải thêm nhóm / hội thoại khi trang có trên 50 hội thoại -->
              <div
                v-if="STORE.has_more_conversations.value"
                class="bg-slate-50/70 p-2 text-center"
              >
                <button
                  type="button"
                  :disabled="STORE.is_loading_more_conversations.value"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
                  @click="STORE.loadMoreConversations()"
                >
                  <Loader2
                    v-if="STORE.is_loading_more_conversations.value"
                    class="h-3.5 w-3.5 animate-spin text-blue-600"
                  />
                  <ChevronDown v-else class="h-3.5 w-3.5" />
                  {{
                    STORE.is_loading_more_conversations.value
                      ? t('conv_loading_more')
                      : t('conv_load_more')
                  }}
                </button>
              </div>
            </template>
          </div>

          <!-- Thêm nhanh bằng ID thủ công (thu gọn mặc định) -->
          <div class="mt-2.5">
            <button
              type="button"
              class="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-blue-600"
              @click="is_manual_id_open = !is_manual_id_open"
            >
              <Plus class="h-3.5 w-3.5" />
              {{ t('manual_client_title') }}
            </button>

            <div
              v-if="is_manual_id_open"
              class="mt-2 space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3"
            >
              <div class="grid gap-2 sm:grid-cols-2">
                <input
                  v-model="STORE.manual_client_id.value"
                  type="text"
                  :placeholder="t('manual_client_placeholder')"
                  class="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                />
                <input
                  v-model="STORE.manual_client_label.value"
                  type="text"
                  :placeholder="t('manual_client_name_placeholder')"
                  class="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    v-model="STORE.manual_client_is_group.value"
                    type="checkbox"
                    class="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  {{ t('manual_client_is_group') }}
                </label>
                <button
                  type="button"
                  :disabled="
                    !STORE.manual_client_id.value.trim() ||
                    STORE.IS_TARGET_LIMIT_REACHED.value
                  "
                  class="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-40"
                  @click="STORE.addManualTarget()"
                >
                  <Plus class="h-3.5 w-3.5" />
                  {{ t('manual_client_add') }}
                </button>
              </div>
            </div>
          </div>

          <!-- Khu vực các đích đã chọn + chế độ gửi khi chọn >= 2 nhóm -->
          <div
            v-if="STORE.selected_targets.value.length > 0"
            class="mt-3.5 space-y-3 rounded-2xl border border-blue-200/70 bg-blue-50/35 p-3.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Users class="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {{
                    STORE.IS_MULTI_TARGET_MODE.value
                      ? t('multi_rules_title')
                      : `${t('conv_selected_count')} (1)`
                  }}
                </span>
              </div>
              <button
                type="button"
                class="text-[11px] font-medium text-slate-500 transition hover:text-rose-600"
                @click="STORE.selected_targets.value = []"
              >
                {{ t('conv_clear_all') }}
              </button>
            </div>

            <!-- Chọn chế độ Gửi đồng loạt vs Chọn lọc theo tình huống -->
            <div v-if="STORE.IS_MULTI_TARGET_MODE.value" class="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                class="rounded-xl border p-2.5 text-left transition"
                :class="
                  STORE.multi_target_mode.value === 'broadcast'
                    ? 'border-blue-500 bg-white shadow-sm ring-2 ring-blue-500/15'
                    : 'border-slate-200/80 bg-white/70 hover:bg-white'
                "
                @click="STORE.multi_target_mode.value = 'broadcast'"
              >
                <div class="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Radio
                    class="h-3.5 w-3.5 shrink-0"
                    :class="
                      STORE.multi_target_mode.value === 'broadcast'
                        ? 'text-blue-600'
                        : 'text-slate-400'
                    "
                  />
                  <span>{{ t('multi_mode_broadcast') }}</span>
                </div>
                <p class="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {{ t('multi_mode_broadcast_desc') }}
                </p>
              </button>

              <button
                type="button"
                class="rounded-xl border p-2.5 text-left transition"
                :class="
                  STORE.multi_target_mode.value === 'selective'
                    ? 'border-blue-500 bg-white shadow-sm ring-2 ring-blue-500/15'
                    : 'border-slate-200/80 bg-white/70 hover:bg-white'
                "
                @click="STORE.multi_target_mode.value = 'selective'"
              >
                <div class="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Sparkles
                    class="h-3.5 w-3.5 shrink-0"
                    :class="
                      STORE.multi_target_mode.value === 'selective'
                        ? 'text-blue-600'
                        : 'text-slate-400'
                    "
                  />
                  <span>{{ t('multi_mode_selective') }}</span>
                </div>
                <p class="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {{ t('multi_mode_selective_desc') }}
                </p>
              </button>
            </div>

            <!-- Dạng thẻ chip gọn có hiệu ứng thêm/xoá mượt -->
            <TransitionGroup
              v-if="
                !STORE.IS_MULTI_TARGET_MODE.value ||
                STORE.multi_target_mode.value === 'broadcast'
              "
              name="chip"
              tag="div"
              class="flex flex-wrap gap-2"
            >
              <div
                v-for="target_entry in STORE.selected_targets.value"
                :key="target_entry.client_id"
                class="inline-flex max-w-full items-center gap-2 rounded-full border border-blue-200/80 bg-white py-1 pl-1.5 pr-2 shadow-sm"
              >
                <img
                  v-if="canShowAvatar(CONVERSATION_AVATAR_MAP[target_entry.client_id])"
                  :src="CONVERSATION_AVATAR_MAP[target_entry.client_id]"
                  :alt="target_entry.label"
                  class="h-5 w-5 shrink-0 rounded-full object-cover"
                  @error="markAvatarFailed(CONVERSATION_AVATAR_MAP[target_entry.client_id])"
                />
                <span
                  v-else
                  class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold"
                  :class="getAvatarTintClass(target_entry.client_id)"
                >
                  {{ getMonogram(target_entry.label) }}
                </span>
                <span class="max-w-[180px] truncate text-xs font-medium text-slate-800">
                  {{ target_entry.label }}
                </span>
                <button
                  type="button"
                  class="rounded-full p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
                  @click="STORE.removeSelectedTarget(target_entry.client_id)"
                >
                  <X class="h-3 w-3" />
                </button>
              </div>
            </TransitionGroup>

            <!-- Dạng thẻ chi tiết kèm ô quy tắc (chỉ khi bật chế độ Gửi chọn lọc) -->
            <div v-else class="space-y-2">
              <div
                v-for="target_entry in STORE.selected_targets.value"
                :key="target_entry.client_id"
                class="rounded-xl border border-blue-200/70 bg-white p-3"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <img
                      v-if="canShowAvatar(CONVERSATION_AVATAR_MAP[target_entry.client_id])"
                      :src="CONVERSATION_AVATAR_MAP[target_entry.client_id]"
                      :alt="target_entry.label"
                      class="h-6 w-6 shrink-0 rounded-full object-cover"
                      @error="markAvatarFailed(CONVERSATION_AVATAR_MAP[target_entry.client_id])"
                    />
                    <span
                      v-else
                      class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                      :class="getAvatarTintClass(target_entry.client_id)"
                    >
                      {{ getMonogram(target_entry.label) }}
                    </span>
                    <span class="truncate text-xs font-semibold text-slate-900">
                      {{ target_entry.label }}
                    </span>
                    <span
                      class="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                      :class="
                        target_entry.is_group
                          ? 'bg-sky-100/80 text-sky-700'
                          : 'bg-slate-100 text-slate-600'
                      "
                    >
                      {{
                        target_entry.is_group
                          ? t('conv_badge_group')
                          : t('conv_badge_direct')
                      }}
                    </span>
                  </div>
                  <button
                    type="button"
                    class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
                    @click="STORE.removeSelectedTarget(target_entry.client_id)"
                  >
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>

                <div class="mt-2 space-y-1.5">
                  <input
                    :value="target_entry.purpose"
                    type="text"
                    :placeholder="t('purpose_placeholder')"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    @input="
                      STORE.updateTargetPurpose(
                        target_entry.client_id,
                        ($event.target as HTMLInputElement).value,
                      )
                    "
                  />
                  <div class="flex flex-wrap gap-1">
                    <button
                      type="button"
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                      @click="
                        STORE.updateTargetPurpose(
                          target_entry.client_id,
                          t('quick_rule_booking'),
                        )
                      "
                    >
                      + {{ t('quick_rule_booking') }}
                    </button>
                    <button
                      type="button"
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                      @click="
                        STORE.updateTargetPurpose(
                          target_entry.client_id,
                          t('quick_rule_support'),
                        )
                      "
                    >
                      + {{ t('quick_rule_support') }}
                    </button>
                    <button
                      type="button"
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                      @click="
                        STORE.updateTargetPurpose(
                          target_entry.client_id,
                          t('quick_rule_ai_issue'),
                        )
                      "
                    >
                      + {{ t('quick_rule_ai_issue') }}
                    </button>
                    <button
                      type="button"
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                      @click="
                        STORE.updateTargetPurpose(
                          target_entry.client_id,
                          t('quick_rule_broadcast'),
                        )
                      "
                    >
                      + {{ t('quick_rule_broadcast') }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- BƯỚC 3: TÌNH HUỐNG GỬI THÔNG BÁO (CHỐT ĐƠN / GẮN THẺ HỖ TRỢ / DỪNG AI) -->
      <section
        class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div class="flex items-start gap-3">
          <span
            class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition"
            :class="
              STORE.HAS_ANY_TRIGGER.value
                ? 'bg-emerald-500 text-white'
                : 'bg-rose-500 text-white'
            "
          >
            <Check v-if="STORE.HAS_ANY_TRIGGER.value" class="h-3.5 w-3.5" />
            <span v-else>3</span>
          </span>
          <div>
            <h2 class="text-sm font-semibold tracking-tight text-slate-900">
              {{ t('step3_triggers_title').replace(/^3\.\s*/, '') }}
            </h2>
            <p class="mt-0.5 text-xs leading-relaxed text-slate-500">
              {{ t('step3_triggers_desc') }}
            </p>
          </div>
        </div>

        <div
          class="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/40 px-3.5"
        >
          <!-- Tình huống 1: Chốt / cập nhật / hủy đơn & đặt lịch (mặc định BẬT) -->
          <div class="flex items-center justify-between gap-3 py-3">
            <div class="flex min-w-0 items-start gap-2.5">
              <span
                class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"
              >
                <ShoppingBag class="h-3.5 w-3.5" />
              </span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-slate-800">
                  {{ t('trigger_order_label') }}
                </p>
                <p class="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  {{ t('trigger_order_desc') }}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="STORE.trigger_order_booking.value"
              class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              :class="STORE.trigger_order_booking.value ? 'bg-emerald-500' : 'bg-slate-200'"
              @click="STORE.trigger_order_booking.value = !STORE.trigger_order_booking.value"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200"
                :class="STORE.trigger_order_booking.value ? 'translate-x-4' : 'translate-x-0.5'"
              />
            </button>
          </div>

          <!-- Tình huống 2: AI gắn thẻ cần nhân viên hỗ trợ -->
          <div class="space-y-2.5 py-3">
            <div class="flex items-center justify-between gap-3">
              <div class="flex min-w-0 items-start gap-2.5">
                <span
                  class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600"
                >
                  <Tag class="h-3.5 w-3.5" />
                </span>
                <div class="min-w-0">
                  <p class="text-xs font-semibold text-slate-800">
                    {{ t('trigger_label_label') }}
                  </p>
                  <p class="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    {{ t('trigger_label_desc') }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="STORE.trigger_support_label.value"
                class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                :class="STORE.trigger_support_label.value ? 'bg-emerald-500' : 'bg-slate-200'"
                @click="STORE.trigger_support_label.value = !STORE.trigger_support_label.value"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200"
                  :class="STORE.trigger_support_label.value ? 'translate-x-4' : 'translate-x-0.5'"
                />
              </button>
            </div>

            <Transition name="fade-slide">
              <div
                v-if="STORE.trigger_support_label.value"
                class="space-y-1 pl-9"
              >
                <label class="block text-[11px] font-medium text-slate-600">
                  {{ t('trigger_label_names_label') }}
                </label>
                <input
                  v-model="STORE.support_label_names.value"
                  type="text"
                  :placeholder="t('trigger_label_names_placeholder')"
                  class="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
                <p class="text-[11px] text-slate-400">
                  {{ t('trigger_label_names_hint') }}
                </p>
              </div>
            </Transition>
          </div>

          <!-- Tình huống 3: AI dừng trả lời & chuyển nhân viên -->
          <div class="flex items-center justify-between gap-3 py-3">
            <div class="flex min-w-0 items-start gap-2.5">
              <span
                class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600"
              >
                <PauseCircle class="h-3.5 w-3.5" />
              </span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-slate-800">
                  {{ t('trigger_stop_label') }}
                </p>
                <p class="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  {{ t('trigger_stop_desc') }}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="STORE.trigger_ai_stopped.value"
              class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              :class="STORE.trigger_ai_stopped.value ? 'bg-emerald-500' : 'bg-slate-200'"
              @click="STORE.trigger_ai_stopped.value = !STORE.trigger_ai_stopped.value"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200"
                :class="STORE.trigger_ai_stopped.value ? 'translate-x-4' : 'translate-x-0.5'"
              />
            </button>
          </div>
        </div>

        <!-- Cảnh báo khi tắt toàn bộ tình huống -->
        <div
          v-if="!STORE.HAS_ANY_TRIGGER.value"
          class="mt-3 flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <ShieldAlert class="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
          <span>{{ t('trigger_none_warning') }}</span>
        </div>

        <!-- Ghi chú nhẹ khi bật tình huống báo hỗ trợ / dừng AI -->
        <div
          v-else-if="STORE.HAS_AI_ISSUE_TRIGGERS.value"
          class="mt-3 flex items-start gap-2 rounded-xl border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-[11px] leading-relaxed text-sky-900"
        >
          <Info class="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
          <span>{{ t('trigger_ai_issue_note') }}</span>
        </div>
      </section>

      <!-- BƯỚC 4: TỰ ĐỘNG ĐÍNH KÈM THÔNG TIN KHÁCH (SWITCH TOGGLE + LIVE PREVIEW) -->
      <section
        class="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div class="flex items-start gap-3">
          <span
            class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600"
          >
            4
          </span>
          <div>
            <h2 class="text-sm font-semibold tracking-tight text-slate-900">
              {{ t('appendix_title').replace(/^4\.\s*/, '') }}
            </h2>
            <p class="mt-0.5 text-xs leading-relaxed text-slate-500">
              {{ t('appendix_desc') }}
            </p>
          </div>
        </div>

        <div class="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/40 px-3.5">
          <!-- Switch 1: Đính kèm User ID -->
          <div class="flex items-center justify-between gap-3 py-3">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-slate-800">
                {{ t('appendix_client_id_label').replace(/\s*\(\{\{ctx\.client_id\}\}\)/, '') }}
              </p>
              <p class="mt-0.5 text-[11px] text-slate-500">
                {{ t('appendix_client_id_desc') }}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="STORE.append_client_id.value"
              class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              :class="STORE.append_client_id.value ? 'bg-emerald-500' : 'bg-slate-200'"
              @click="STORE.append_client_id.value = !STORE.append_client_id.value"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200"
                :class="STORE.append_client_id.value ? 'translate-x-4' : 'translate-x-0.5'"
              />
            </button>
          </div>

          <!-- Switch 2: Đính kèm Link hội thoại -->
          <div class="space-y-2.5 py-3">
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="text-xs font-semibold text-slate-800">
                  {{ t('appendix_chat_link_label') }}
                </p>
                <p class="mt-0.5 text-[11px] text-slate-500">
                  {{ t('appendix_chat_link_desc') }}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="STORE.append_chat_link.value"
                class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                :class="STORE.append_chat_link.value ? 'bg-emerald-500' : 'bg-slate-200'"
                @click="STORE.append_chat_link.value = !STORE.append_chat_link.value"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200"
                  :class="STORE.append_chat_link.value ? 'translate-x-4' : 'translate-x-0.5'"
                />
              </button>
            </div>

            <!-- Ẩn chuỗi biến {{ctx.page_id}} mặc định sau nút "Tuỳ chỉnh mẫu link" cho sạch giao diện -->
            <div v-if="STORE.append_chat_link.value" class="space-y-2">
              <button
                type="button"
                class="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 transition hover:text-blue-800"
                @click="is_link_template_editor_open = !is_link_template_editor_open"
              >
                <SlidersHorizontal class="h-3 w-3" />
                {{
                  is_link_template_editor_open
                    ? t('appendix_hide_link_editor')
                    : t('appendix_customize_link')
                }}
              </button>

              <Transition name="fade-slide">
                <div v-if="is_link_template_editor_open" class="space-y-1">
                  <div class="relative">
                    <Link2
                      class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      v-model="STORE.chat_link_template.value"
                      type="text"
                      :placeholder="t('appendix_chat_link_placeholder')"
                      class="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 font-mono text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                  <p class="text-[11px] text-slate-400">
                    {{ t('appendix_chat_link_hint') }}
                  </p>
                </div>
              </Transition>
            </div>
          </div>
        </div>

        <!-- Khung xem trước trực tiếp mô phỏng tin nhắn thực tế trong phòng chat Zalo -->
        <div class="mt-3.5 overflow-hidden rounded-2xl border border-sky-200/70 bg-[#e8f1f8]">
          <!-- Thanh đầu phòng chat mini -->
          <div
            class="flex items-center justify-between gap-2 border-b border-sky-200/60 bg-white/75 px-3.5 py-2 backdrop-blur-sm"
          >
            <div class="flex min-w-0 items-center gap-1.5 text-[11px]">
              <MessageSquare class="h-3.5 w-3.5 shrink-0 text-sky-600" />
              <span class="shrink-0 font-medium text-slate-500">
                {{ t('preview_to_prefix') }}
              </span>
              <span class="truncate font-semibold text-slate-800">
                {{ PREVIEW_TARGET_SUMMARY }}
              </span>
            </div>
            <span
              class="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200/80"
            >
              <PlatformIcon
                :platform="STORE.SELECTED_PAGE.value?.type"
                size_class="h-3 w-3"
              />
              {{ t('preview_label') }}
            </span>
          </div>

          <!-- Nội dung bong bóng tin nhắn kiểu Zalo -->
          <div class="flex items-start gap-2.5 p-3.5">
            <img
              v-if="canShowAvatar(STORE.SELECTED_PAGE.value?.avatar)"
              :src="STORE.SELECTED_PAGE.value?.avatar"
              :alt="STORE.SELECTED_PAGE.value?.name || 'Sender'"
              class="mt-0.5 h-8 w-8 shrink-0 rounded-full border border-white object-cover shadow-sm"
              @error="markAvatarFailed(STORE.SELECTED_PAGE.value?.avatar)"
            />
            <span
              v-else
              class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white text-[11px] font-bold shadow-sm"
              :class="getAvatarTintClass(STORE.selected_page_id.value || 'preview')"
            >
              {{ getMonogram(STORE.SELECTED_PAGE.value?.name || 'RETION') }}
            </span>

            <div class="min-w-0 max-w-lg flex-1">
              <p class="mb-1 pl-1 text-[11px] font-medium text-slate-500">
                {{ STORE.SELECTED_PAGE.value?.name || 'RETION AI' }}
              </p>
              <div
                class="rounded-2xl rounded-tl-sm border border-sky-100 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800 shadow-sm"
              >
                <p>{{ PREVIEW_SAMPLE_TEXT }}</p>
                <p v-if="STORE.append_client_id.value" class="mt-1 text-slate-600">
                  • User Id: <span class="font-mono text-[11px]">8780300047720658810</span>
                </p>
                <p
                  v-if="STORE.append_chat_link.value && PREVIEW_CHAT_LINK"
                  class="mt-1 break-all text-slate-600"
                >
                  • Link chat:
                  <span class="text-blue-600 underline decoration-blue-300">
                    {{ PREVIEW_CHAT_LINK }}
                  </span>
                </p>
                <div
                  class="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-400"
                >
                  <span class="tabular-nums">{{ PREVIEW_TIME_TEXT }}</span>
                  <span class="inline-flex items-center gap-0.5 font-medium text-sky-600">
                    <CheckCheck class="h-3 w-3" />
                    {{ t('preview_sent_status') }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- THANH HÀNH ĐỘNG CHÍNH -->
      <div
        class="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            :disabled="
              STORE.is_saving.value ||
              !STORE.selected_page_id.value ||
              !STORE.selected_targets.value.length ||
              !STORE.HAS_ANY_TRIGGER.value
            "
            class="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            :class="
              is_save_success_flash
                ? 'bg-emerald-600 shadow-emerald-600/20 hover:bg-emerald-700'
                : 'bg-blue-600 shadow-blue-600/20 hover:bg-blue-700'
            "
            @click="handleSaveConfiguration()"
          >
            <Loader2 v-if="STORE.is_saving.value" class="h-3.5 w-3.5 animate-spin" />
            <Check v-else-if="is_save_success_flash" class="h-3.5 w-3.5" />
            <Save v-else class="h-3.5 w-3.5" />
            {{
              STORE.is_saving.value
                ? t('action_saving')
                : is_save_success_flash
                  ? t('action_saved_flash')
                  : t('action_save')
            }}
          </button>

          <!-- Nút đồng bộ token riêng chỉ hiển thị trong dev_mode hoặc khi nhập token thủ công -->
          <button
            v-if="
              frame_state.dev_mode ||
              STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'
            "
            type="button"
            :disabled="
              STORE.is_syncing_token.value ||
              !STORE.selected_page_id.value ||
              !STORE.RESOLVED_TOKEN_SOURCE.value.token_value
            "
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="STORE.syncSecretOnly()"
          >
            <RefreshCw
              class="h-3.5 w-3.5"
              :class="{ 'animate-spin': STORE.is_syncing_token.value }"
            />
            {{
              STORE.is_syncing_token.value
                ? t('action_syncing')
                : t('action_sync_token')
            }}
          </button>
        </div>

        <button
          type="button"
          :disabled="!STORE.selected_page_id.value || !STORE.selected_targets.value.length"
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="STORE.is_test_panel_open.value = !STORE.is_test_panel_open.value"
        >
          <Send class="h-3.5 w-3.5" />
          {{ t('action_test_toggle') }}
        </button>
      </div>

      <!-- Thông báo lỗi trực tiếp ngay dưới nút Lưu -->
      <div
        v-if="STORE.save_error_message.value"
        class="flex items-start justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
      >
        <div class="flex items-start gap-2">
          <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span class="leading-relaxed">{{ STORE.save_error_message.value }}</span>
        </div>
        <button
          type="button"
          class="rounded-lg p-1 text-rose-700/70 hover:bg-rose-100 hover:text-rose-900"
          @click="STORE.save_error_message.value = ''"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- Thông báo đã lưu thành công -->
      <div
        v-if="STORE.has_just_saved.value"
        class="flex items-start justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-900"
      >
        <div class="flex items-start gap-2.5">
          <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div class="space-y-0.5">
            <p class="font-semibold">{{ t('save_reload_notice_title') }}</p>
            <p class="leading-relaxed text-emerald-800">
              {{ t('save_reload_notice_desc') }}
            </p>
          </div>
        </div>
        <button
          type="button"
          class="rounded-lg p-1 text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-900"
          @click="STORE.has_just_saved.value = false"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- KHỐI GỬI TIN NHẮN THỬ NGHIỆM -->
      <Transition name="fade-slide">
        <section
          v-if="STORE.is_test_panel_open.value"
          class="space-y-3 rounded-2xl border border-blue-200/80 bg-white p-4 shadow-sm"
        >
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold text-slate-900">
              {{ t('test_panel_title') }}
            </h3>
            <p class="mt-0.5 text-xs text-slate-500">
              {{ t('test_panel_desc') }}
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="STORE.is_test_panel_open.value = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="STORE.selected_targets.value.length > 1">
          <label class="mb-1 block text-[11px] font-medium text-slate-600">
            {{ t('test_target_label') }}
          </label>
          <select
            v-model="STORE.test_target_client_id.value"
            class="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option
              v-for="target_entry in STORE.selected_targets.value"
              :key="target_entry.client_id"
              :value="target_entry.client_id"
            >
              {{ target_entry.label }}
            </option>
          </select>
        </div>

        <div>
          <label class="mb-1 block text-[11px] font-medium text-slate-600">
            {{ t('test_message_label') }}
          </label>
          <textarea
            v-model="STORE.test_message_text.value"
            rows="2"
            class="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />
        </div>

        <button
          type="button"
          :disabled="STORE.is_testing_send.value || !STORE.test_message_text.value.trim()"
          class="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          @click="STORE.executeTestSend()"
        >
          <Loader2
            v-if="STORE.is_testing_send.value"
            class="h-3.5 w-3.5 animate-spin"
          />
          <Send v-else class="h-3.5 w-3.5" />
          {{
            STORE.is_testing_send.value ? t('test_sending') : t('test_send_btn')
          }}
        </button>

        <div
          v-if="STORE.last_test_result.value"
          class="rounded-xl border p-3 text-xs"
          :class="
            STORE.last_test_result.value.is_ok
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          "
        >
          <template v-if="STORE.last_test_result.value.is_ok">
            <p class="flex items-center gap-1.5 font-semibold">
              <CheckCheck class="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{{ t('test_ok_prefix') }} ({{ STORE.last_test_result.value.sent_at }})</span>
            </p>
            <p class="mt-1 font-mono text-[11px] opacity-80">
              recipient_id: {{ STORE.last_test_result.value.recipient_id }}
              <span v-if="STORE.last_test_result.value.message_id">
                · message_id: {{ STORE.last_test_result.value.message_id }}
              </span>
            </p>
          </template>
          <template v-else>
            <p class="font-semibold">
              {{ t('test_err_prefix') }} {{ STORE.last_test_result.value.error_message }}
            </p>
          </template>
        </div>
        </section>
      </Transition>

      <!-- KHỐI CHẾ ĐỘ NHÀ PHÁT TRIỂN (dev_mode=1 hoặc ?demo=1) -->
      <section
        v-if="frame_state.dev_mode || session_state.is_demo_mode"
        class="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5"
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
            @click="is_dev_json_open = !is_dev_json_open"
          >
            <Code2 class="h-4 w-4 text-slate-500" />
            {{ t('dev_panel_title') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
            @click="copyGeneratedJson()"
          >
            <Copy class="h-3 w-3" />
            {{ t('dev_copy_json') }}
          </button>
        </div>

        <pre
          v-if="is_dev_json_open"
          class="thin-scrollbar mt-2.5 max-h-64 overflow-auto rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100"
        >{{ PRETTY_TOOL_JSON }}</pre>
      </section>
    </template>
  </div>
</template>
