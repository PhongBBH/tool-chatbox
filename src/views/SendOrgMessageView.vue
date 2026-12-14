<script setup lang="ts">
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  KeyRound,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useSession } from '@/app/session'
import { useSendOrgMessage } from '@/composables/use_send_org_message'
import { showToast } from '@/composables/use_toast'
import { useI18n } from '@/i18n/messages'
import type { ConversationDisplayStyle } from '@/api/retion_api'

const { session_state, frame_state, setLocale } = useSession()
const { t } = useI18n()

const STORE = useSendOrgMessage()
const is_manual_id_open = ref(false)
const is_dev_json_open = ref(false)

/** Danh sách nhãn nền tảng dễ hiểu cho người dùng */
const PLATFORM_BADGE_MAP: Record<string, { label: string; badge_class: string }> = {
  ZALO_PERSONAL: {
    label: 'Zalo Cá nhân',
    badge_class: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  ZALO_OA: {
    label: 'Zalo OA',
    badge_class: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  FB_MESS: {
    label: 'Facebook',
    badge_class: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  FB_INSTAGRAM: {
    label: 'Instagram',
    badge_class: 'bg-pink-50 text-pink-700 border-pink-200',
  },
  CHATWORK: {
    label: 'Chatwork',
    badge_class: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  TIKTOK: {
    label: 'TikTok',
    badge_class: 'bg-slate-100 text-slate-700 border-slate-200',
  },
}

/** Lấy nhãn hiển thị loại nền tảng của trang */
function getPlatformBadge(platform_type?: string) {
  if (!platform_type)
    return {
      label: 'Chatbox',
      badge_class: 'bg-slate-50 text-slate-600 border-slate-200',
    }
  return (
    PLATFORM_BADGE_MAP[platform_type] || {
      label: platform_type,
      badge_class: 'bg-slate-50 text-slate-600 border-slate-200',
    }
  )
}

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
  void STORE.initialize()
})
</script>

<template>
  <div class="mx-auto w-full max-w-3xl space-y-4 p-1 text-sm text-slate-800">
    <!-- Dải thông báo chế độ xem trước cục bộ -->
    <div
      v-if="session_state.is_demo_mode"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
    >
      <div class="flex items-center gap-2">
        <AlertTriangle class="h-4 w-4 shrink-0 text-amber-600" />
        <span>{{ t('demo_banner') }}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="rounded border px-2 py-0.5 font-medium transition"
          :class="
            session_state.locale === 'vi'
              ? 'border-amber-400 bg-amber-200/70 text-amber-950'
              : 'border-amber-200 bg-white text-amber-700 hover:bg-amber-100'
          "
          @click="setLocale('vi')"
        >
          VI
        </button>
        <button
          type="button"
          class="rounded border px-2 py-0.5 font-medium transition"
          :class="
            session_state.locale === 'en'
              ? 'border-amber-400 bg-amber-200/70 text-amber-950'
              : 'border-amber-200 bg-white text-amber-700 hover:bg-amber-100'
          "
          @click="setLocale('en')"
        >
          EN
        </button>
      </div>
    </div>

    <!-- Thanh tiêu đề & trạng thái kết nối -->
    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-base font-semibold text-slate-900">
              {{ t('app_title') }}
            </h1>
            <span
              v-if="STORE.CONFIG_STATUS.value === 'ready'"
              class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
            >
              <CheckCircle2 class="h-3.5 w-3.5" />
              {{ t('status_ready') }}
            </span>
            <span
              v-else-if="STORE.CONFIG_STATUS.value === 'missing_secret'"
              class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700"
            >
              <KeyRound class="h-3.5 w-3.5" />
              {{ t('status_missing_secret') }}
            </span>
            <span
              v-else-if="STORE.CONFIG_STATUS.value === 'tool_not_found'"
              class="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700"
            >
              <ShieldAlert class="h-3.5 w-3.5" />
              Tool not found
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
            >
              {{ t('status_incomplete') }}
            </span>
          </div>
          <p class="text-xs leading-relaxed text-slate-500">
            {{ t('app_subtitle') }}
          </p>
        </div>

        <!-- Huy hiệu trạng thái chế độ đơn/đa đích và khoá bí mật -->
        <div v-if="!STORE.is_initializing.value" class="flex flex-wrap items-center gap-1.5">
          <span
            v-if="STORE.selected_targets.value.length > 0"
            class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium"
            :class="
              STORE.IS_MULTI_TARGET_MODE.value
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            "
          >
            <Users class="h-3.5 w-3.5" />
            {{
              STORE.IS_MULTI_TARGET_MODE.value
                ? t('status_mode_multi')
                : t('status_mode_single')
            }}
          </span>
          <span
            class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium"
            :class="
              STORE.IS_SECRET_PRESENT_IN_AGENT.value
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            "
          >
            <KeyRound class="h-3.5 w-3.5" />
            {{
              STORE.IS_SECRET_PRESENT_IN_AGENT.value
                ? t('status_secret_ok')
                : t('status_secret_missing')
            }}
          </span>
          <span
            v-if="
              STORE.IS_ANTI_DUP_MEMORY_SYNCED.value ||
              STORE.enable_anti_duplicate_memory.value
            "
            class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium"
            :class="
              STORE.IS_ANTI_DUP_MEMORY_SYNCED.value
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-blue-200 bg-blue-50 text-blue-700'
            "
          >
            <ShieldCheck class="h-3.5 w-3.5" />
            {{
              STORE.IS_ANTI_DUP_MEMORY_SYNCED.value
                ? t('status_anti_dup_ok')
                : t('status_anti_dup_pending')
            }}
          </span>
        </div>
      </div>

      <!-- Lỗi tải ban đầu -->
      <div
        v-if="STORE.init_error_message.value"
        class="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
      >
        <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0" />
        <div class="space-y-1">
          <p class="font-medium">{{ STORE.init_error_message.value }}</p>
          <button
            type="button"
            class="inline-flex items-center gap-1 font-medium underline hover:text-rose-900"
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
        class="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
      >
        <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {{ t('status_tool_not_found') }}
          <code class="ml-1 rounded bg-rose-100 px-1 py-0.5 font-mono text-[11px]">
            {{ frame_state.workflow_name }}/{{ frame_state.tool_name }}
          </code>
        </span>
      </div>
    </div>

    <!-- Khung đang tải ban đầu -->
    <div
      v-if="STORE.is_initializing.value"
      class="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-12 text-slate-500"
    >
      <Loader2 class="h-5 w-5 animate-spin text-blue-600" />
      <span>Đang tải cấu hình...</span>
    </div>

    <template v-else>
      <!-- BƯỚC 1: CHỌN TRANG GỬI TIN -->
      <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div class="mb-3">
          <h2 class="text-sm font-semibold text-slate-900">
            {{ t('step1_title') }}
          </h2>
          <p class="mt-0.5 text-xs text-slate-500">
            {{ t('step1_desc') }}
          </p>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <!-- Bộ lọc tổ chức -->
          <div>
            <label class="mb-1 block text-xs font-medium text-slate-700">
              {{ t('org_label') }}
            </label>
            <div class="relative">
              <select
                v-model="STORE.selected_org_id.value"
                class="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-sm text-slate-800 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option :value="STORE.ALL_ORGS_FILTER">
                  {{ t('org_all') }}
                </option>
                <option
                  v-for="org_entry in STORE.org_records.value"
                  :key="org_entry.org_id"
                  :value="org_entry.org_id"
                >
                  {{ org_entry.org_info?.org_name || org_entry.org_id }}
                </option>
              </select>
              <ChevronDown
                class="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
            </div>
          </div>

          <!-- Tìm kiếm nhanh trang -->
          <div>
            <label class="mb-1 block text-xs font-medium text-slate-700">
              {{ t('page_label') }}
            </label>
            <div class="relative">
              <Search
                class="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                v-model="STORE.page_search_keyword.value"
                type="text"
                :placeholder="t('page_search_placeholder')"
                class="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>

        <!-- Danh sách trang cuộn gọn có giới hạn chiều cao cố định (chuẩn iframe) -->
        <div
          class="thin-scrollbar mt-3 max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100"
        >
          <div
            v-if="!STORE.FILTERED_PAGES.value.length"
            class="px-3 py-5 text-center text-xs text-slate-400"
          >
            {{ t('page_empty') }}
          </div>
          <button
            v-for="page_entry in STORE.FILTERED_PAGES.value"
            :key="page_entry.fb_page_id"
            type="button"
            class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition"
            :class="
              STORE.selected_page_id.value === page_entry.fb_page_id
                ? 'bg-blue-50/80'
                : 'bg-white hover:bg-slate-50'
            "
            @click="STORE.selectTargetPage(page_entry.fb_page_id)"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <span
                class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                :class="
                  STORE.selected_page_id.value === page_entry.fb_page_id
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white'
                "
              >
                <Check
                  v-if="STORE.selected_page_id.value === page_entry.fb_page_id"
                  class="h-2.5 w-2.5"
                />
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="truncate font-medium text-slate-900">
                    {{ page_entry.name || page_entry.fb_page_id }}
                  </span>
                  <span
                    v-if="page_entry.is_disconnected"
                    class="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700"
                  >
                    {{ t('page_disconnected') }}
                  </span>
                </div>
                <p class="truncate font-mono text-[11px] text-slate-400">
                  ID: {{ page_entry.fb_page_id }}
                </p>
              </div>
            </div>
            <span
              class="shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium"
              :class="getPlatformBadge(page_entry.type).badge_class"
            >
              {{ getPlatformBadge(page_entry.type).label }}
            </span>
          </button>
        </div>

        <!-- Trạng thái token xác thực của trang đang chọn -->
        <div v-if="STORE.selected_page_id.value" class="mt-3 space-y-2">
          <div
            v-if="STORE.is_loading_page_token.value"
            class="flex items-center gap-2 text-xs text-slate-500"
          >
            <Loader2 class="h-3.5 w-3.5 animate-spin text-blue-600" />
            <span>Đang kiểm tra token xác thực của trang...</span>
          </div>

          <div
            v-else-if="STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'page_token'"
            class="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800"
          >
            <KeyRound class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              {{ t('token_badge_page') }} →
              <code class="font-mono font-semibold">
                {{ STORE.TARGET_SECRET_NAME.value }}
              </code>
            </span>
          </div>

          <div
            v-else-if="STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'org_secret'"
            class="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-800"
          >
            <KeyRound class="h-3.5 w-3.5 shrink-0 text-blue-600" />
            <span>
              {{ t('token_badge_org') }} →
              <code class="font-mono font-semibold">
                {{ STORE.TARGET_SECRET_NAME.value }}
              </code>
            </span>
          </div>

          <div
            v-else-if="STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'existing_secret'"
            class="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
          >
            <KeyRound class="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              {{ t('token_badge_existing') }}:
              <code class="font-mono font-semibold">
                {{ STORE.TARGET_SECRET_NAME.value }}
              </code>
            </span>
          </div>

          <div
            v-else-if="
              STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'missing' ||
              STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'
            "
            class="space-y-2 rounded-lg border p-3 text-xs"
            :class="
              STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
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
              <span>
                {{
                  STORE.RESOLVED_TOKEN_SOURCE.value.kind === 'manual'
                    ? `${t('manual_token_label')} → ${STORE.TARGET_SECRET_NAME.value}`
                    : t('token_badge_missing')
                }}
              </span>
            </div>
            <div>
              <label class="mb-1 block font-medium">
                {{ t('manual_token_label') }}
              </label>
              <input
                v-model="STORE.manual_auth_token.value"
                type="password"
                autocomplete="off"
                :placeholder="t('manual_token_placeholder')"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- BƯỚC 2: CHỌN 1 HOẶC NHIỀU NHÓM / HỘI THOẠI NHẬN TIN -->
      <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-slate-900">
              {{ t('step2_title') }}
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">
              {{ t('step2_desc') }}
            </p>
          </div>
          <span
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
            :class="
              STORE.IS_TARGET_LIMIT_REACHED.value
                ? 'bg-amber-100 text-amber-800'
                : STORE.selected_targets.value.length > 0
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-slate-100 text-slate-600'
            "
          >
            {{ t('conv_selected_count') }}: {{ STORE.selected_targets.value.length }} / {{ STORE.MAX_SELECTED_TARGETS }}
          </span>
        </div>

        <!-- Thông báo đạt giới hạn tối đa 5 nhóm -->
        <div
          v-if="STORE.IS_TARGET_LIMIT_REACHED.value"
          class="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{{ t('conv_limit_reached_banner') }}</span>
        </div>

        <!-- Cảnh báo chống vòng lặp tự trả lời -->
        <div
          v-if="STORE.SHOW_ANTI_LOOP_WARNING.value"
          class="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{{ t('conv_anti_loop_warning') }}</span>
        </div>

        <!-- Cảnh báo trộn nhóm và chat 1-1 trên Zalo cá nhân -->
        <div
          v-if="STORE.HAS_MIXED_ZALO_TARGET_TYPES.value"
          class="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{{ t('conv_mixed_type_warning') }}</span>
        </div>

        <div
          v-if="!STORE.selected_page_id.value"
          class="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500"
        >
          {{ t('conv_select_page_first') }}
        </div>

        <template v-else>
          <!-- Thanh lọc và tìm kiếm hội thoại -->
          <div class="flex flex-wrap items-center gap-2">
            <div
              class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
            >
              <button
                type="button"
                class="rounded-md px-2.5 py-1 font-medium transition"
                :class="
                  STORE.conversation_filter_style.value === 'GROUP'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                "
                @click="changeConversationFilter('GROUP')"
              >
                {{ t('filter_group') }}
              </button>
              <button
                type="button"
                class="rounded-md px-2.5 py-1 font-medium transition"
                :class="
                  STORE.conversation_filter_style.value === 'ALL'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                "
                @click="changeConversationFilter('ALL')"
              >
                {{ t('filter_all') }}
              </button>
              <button
                type="button"
                class="rounded-md px-2.5 py-1 font-medium transition"
                :class="
                  STORE.conversation_filter_style.value === 'INBOX'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                "
                @click="changeConversationFilter('INBOX')"
              >
                {{ t('filter_inbox') }}
              </button>
            </div>

            <form
              class="relative flex-1 min-w-[180px]"
              @submit.prevent="STORE.loadConversationsForSelectedPage()"
            >
              <Search
                class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              />
              <input
                v-model="STORE.conversation_search_keyword.value"
                type="text"
                :placeholder="t('conv_search_placeholder')"
                class="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </form>

            <button
              type="button"
              :disabled="STORE.is_loading_conversations.value"
              class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              @click="STORE.loadConversationsForSelectedPage()"
            >
              <RefreshCw
                class="h-3.5 w-3.5"
                :class="{ 'animate-spin': STORE.is_loading_conversations.value }"
              />
              {{ t('conv_reload') }}
            </button>
          </div>

          <!-- Danh sách nhóm / hội thoại (chiều cao tối đa cố định theo chuẩn iframe RETION) -->
          <div
            class="thin-scrollbar mt-3 max-h-64 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100"
          >
            <div
              v-if="STORE.is_loading_conversations.value"
              class="flex items-center justify-center gap-2 py-8 text-xs text-slate-500"
            >
              <Loader2 class="h-4 w-4 animate-spin text-blue-600" />
              <span>{{ t('conv_loading') }}</span>
            </div>

            <div
              v-else-if="!STORE.conversation_records.value.length"
              class="px-3 py-8 text-center text-xs text-slate-400"
            >
              {{ t('conv_empty') }}
            </div>

            <button
              v-for="conv_entry in STORE.conversation_records.value"
              v-else
              :key="conv_entry.fb_client_id"
              type="button"
              class="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left transition"
              :class="
                STORE.isConversationSelected(conv_entry.fb_client_id)
                  ? 'bg-blue-50/80'
                  : STORE.IS_TARGET_LIMIT_REACHED.value
                    ? 'bg-white opacity-50 cursor-not-allowed'
                    : 'bg-white hover:bg-slate-50'
              "
              @click="STORE.toggleConversationTarget(conv_entry)"
            >
              <div class="flex min-w-0 items-start gap-2.5">
                <span
                  class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition"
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
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate font-medium text-slate-900">
                      {{
                        conv_entry.client_name ||
                        conv_entry.client_origin_name ||
                        conv_entry.fb_client_id
                      }}
                    </span>
                    <span
                      class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                      :class="
                        conv_entry.is_group
                          ? 'bg-sky-100 text-sky-700'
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
                    class="mt-0.5 truncate text-xs text-slate-500"
                  >
                    {{ conv_entry.last_message }}
                  </p>
                  <p class="mt-0.5 font-mono text-[11px] text-slate-400">
                    client_id: {{ conv_entry.fb_client_id }}
                  </p>
                </div>
              </div>
              <span
                v-if="conv_entry.last_message_time"
                class="shrink-0 text-[11px] text-slate-400"
              >
                {{ formatRelativeTime(conv_entry.last_message_time) }}
              </span>
            </button>
          </div>

          <!-- Thêm nhanh bằng client_id thủ công -->
          <div class="mt-2.5">
            <button
              type="button"
              class="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
              @click="is_manual_id_open = !is_manual_id_open"
            >
              <Plus class="h-3.5 w-3.5" />
              {{ t('manual_client_title') }}
            </button>

            <div
              v-if="is_manual_id_open"
              class="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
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
                <label class="inline-flex items-center gap-2 text-xs text-slate-700">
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

          <!-- Tóm tắt các đích đã chọn (và nhập quy tắc khi chọn >= 2 đích) -->
          <div
            v-if="STORE.selected_targets.value.length > 0"
            class="mt-4 rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                <MessageSquare class="h-3.5 w-3.5 text-blue-600" />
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
                class="text-xs font-medium text-slate-500 hover:text-rose-600"
                @click="STORE.selected_targets.value = []"
              >
                {{ t('conv_clear_all') }}
              </button>
            </div>

            <!-- Chọn chế độ gửi đồng loạt (mặc định) vs chọn lọc theo tình huống -->
            <div v-if="STORE.IS_MULTI_TARGET_MODE.value" class="space-y-2">
              <div class="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  class="rounded-lg border p-2.5 text-left transition"
                  :class="
                    STORE.multi_target_mode.value === 'broadcast'
                      ? 'border-blue-500 bg-white ring-2 ring-blue-500/20'
                      : 'border-blue-200/70 bg-white/60 hover:bg-white'
                  "
                  @click="STORE.multi_target_mode.value = 'broadcast'"
                >
                  <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <span
                      class="flex h-3.5 w-3.5 items-center justify-center rounded-full border"
                      :class="
                        STORE.multi_target_mode.value === 'broadcast'
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white'
                      "
                    >
                      <Check
                        v-if="STORE.multi_target_mode.value === 'broadcast'"
                        class="h-2.5 w-2.5"
                      />
                    </span>
                    {{ t('multi_mode_broadcast') }}
                  </div>
                  <p class="mt-1 text-[11px] leading-relaxed text-slate-500">
                    {{ t('multi_mode_broadcast_desc') }}
                  </p>
                </button>

                <button
                  type="button"
                  class="rounded-lg border p-2.5 text-left transition"
                  :class="
                    STORE.multi_target_mode.value === 'selective'
                      ? 'border-blue-500 bg-white ring-2 ring-blue-500/20'
                      : 'border-blue-200/70 bg-white/60 hover:bg-white'
                  "
                  @click="STORE.multi_target_mode.value = 'selective'"
                >
                  <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <span
                      class="flex h-3.5 w-3.5 items-center justify-center rounded-full border"
                      :class="
                        STORE.multi_target_mode.value === 'selective'
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white'
                      "
                    >
                      <Check
                        v-if="STORE.multi_target_mode.value === 'selective'"
                        class="h-2.5 w-2.5"
                      />
                    </span>
                    {{ t('multi_mode_selective') }}
                  </div>
                  <p class="mt-1 text-[11px] leading-relaxed text-slate-500">
                    {{ t('multi_mode_selective_desc') }}
                  </p>
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <div
                v-for="target_entry in STORE.selected_targets.value"
                :key="target_entry.client_id"
                class="rounded-lg border border-blue-200/80 bg-white p-2.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0 flex items-center gap-2">
                    <span class="truncate text-xs font-semibold text-slate-900">
                      {{ target_entry.label }}
                    </span>
                    <span
                      class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                      :class="
                        target_entry.is_group
                          ? 'bg-sky-100 text-sky-700'
                          : 'bg-slate-100 text-slate-600'
                      "
                    >
                      {{
                        target_entry.is_group
                          ? t('conv_badge_group')
                          : t('conv_badge_direct')
                      }}
                    </span>
                    <span class="hidden truncate font-mono text-[11px] text-slate-400 sm:inline">
                      {{ target_entry.client_id }}
                    </span>
                  </div>
                  <button
                    type="button"
                    class="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                    @click="STORE.removeSelectedTarget(target_entry.client_id)"
                  >
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>

                <!-- Chỉ hiện ô nhập quy tắc khi người dùng chọn chế độ "Gửi chọn lọc theo tình huống" -->
                <div
                  v-if="
                    STORE.IS_MULTI_TARGET_MODE.value &&
                    STORE.multi_target_mode.value === 'selective'
                  "
                  class="mt-2 space-y-1.5"
                >
                  <input
                    :value="target_entry.purpose"
                    type="text"
                    :placeholder="t('purpose_placeholder')"
                    class="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-700"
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
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-700"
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
                      class="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-700"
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

      <!-- BƯỚC 3: TỰ ĐỘNG ĐÍNH KÈM THÔNG TIN KHÁCH (KHÔNG BẮT BUỘC) -->
      <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
        <div>
          <h2 class="text-sm font-semibold text-slate-900">
            {{ t('appendix_title') }}
          </h2>
          <p class="mt-0.5 text-xs text-slate-500">
            {{ t('appendix_desc') }}
          </p>
        </div>

        <div class="space-y-2.5">
          <!-- Tự động bật Bộ nhớ chống gửi trùng ngay trong 1 lần bấm Lưu -->
          <div class="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-2.5">
            <label class="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                v-model="STORE.enable_anti_duplicate_memory.value"
                type="checkbox"
                class="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div class="space-y-0.5">
                <span class="font-semibold text-slate-900">
                  {{ t('anti_dup_memory_label') }}
                </span>
                <p class="text-[11px] leading-relaxed text-slate-600">
                  {{ t('anti_dup_memory_hint') }}
                </p>
              </div>
            </label>
          </div>

          <label class="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              v-model="STORE.append_client_id.value"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>{{ t('appendix_client_id_label') }}</span>
          </label>

          <div class="space-y-1.5">
            <label class="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                v-model="STORE.append_chat_link.value"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>{{ t('appendix_chat_link_label') }}</span>
            </label>

            <div v-if="STORE.append_chat_link.value" class="pl-6 space-y-1">
              <input
                v-model="STORE.chat_link_template.value"
                type="text"
                :placeholder="t('appendix_chat_link_placeholder')"
                class="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p class="text-[11px] text-slate-400">
                {{ t('appendix_chat_link_hint') }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- THANH HÀNH ĐỘNG CHÍNH -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3"
      >
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            :disabled="
              STORE.is_saving.value ||
              !STORE.selected_page_id.value ||
              !STORE.selected_targets.value.length
            "
            class="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            @click="STORE.saveConfiguration()"
          >
            <Loader2 v-if="STORE.is_saving.value" class="h-3.5 w-3.5 animate-spin" />
            <Save v-else class="h-3.5 w-3.5" />
            {{ STORE.is_saving.value ? t('action_saving') : t('action_save') }}
          </button>

          <button
            type="button"
            :disabled="
              STORE.is_syncing_token.value ||
              !STORE.selected_page_id.value ||
              !STORE.RESOLVED_TOKEN_SOURCE.value.token_value
            "
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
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
          class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="STORE.is_test_panel_open.value = !STORE.is_test_panel_open.value"
        >
          <Send class="h-3.5 w-3.5" />
          {{ t('action_test_toggle') }}
        </button>
      </div>

      <!-- Thông báo lỗi trực tiếp ngay dưới nút Lưu (tránh bị khuất toast trong iframe) -->
      <div
        v-if="STORE.save_error_message.value"
        class="flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
      >
        <div class="flex items-start gap-2">
          <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span class="leading-relaxed">{{ STORE.save_error_message.value }}</span>
        </div>
        <button
          type="button"
          class="rounded p-0.5 text-rose-700/70 hover:bg-rose-100 hover:text-rose-900"
          @click="STORE.save_error_message.value = ''"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- Thông báo đã lưu + nhắc tải lại trang cha tránh bị ghi đè bản cũ trong RAM -->
      <div
        v-if="STORE.has_just_saved.value"
        class="flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
      >
        <div class="flex items-start gap-2">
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
          class="rounded p-0.5 text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-900"
          @click="STORE.has_just_saved.value = false"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- KHỐI GỬI TIN NHẮN THỬ NGHIỆM -->
      <section
        v-if="STORE.is_test_panel_open.value"
        class="rounded-xl border border-blue-200 bg-white p-4 shadow-sm space-y-3"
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
            class="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="STORE.is_test_panel_open.value = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="STORE.selected_targets.value.length > 1">
          <label class="mb-1 block text-xs font-medium text-slate-700">
            {{ t('test_target_label') }}
          </label>
          <select
            v-model="STORE.test_target_client_id.value"
            class="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option
              v-for="target_entry in STORE.selected_targets.value"
              :key="target_entry.client_id"
              :value="target_entry.client_id"
            >
              {{ target_entry.label }} ({{ target_entry.client_id }})
            </option>
          </select>
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-slate-700">
            {{ t('test_message_label') }}
          </label>
          <textarea
            v-model="STORE.test_message_text.value"
            rows="2"
            class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            :disabled="STORE.is_testing_send.value || !STORE.test_message_text.value.trim()"
            class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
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
        </div>

        <div
          v-if="STORE.last_test_result.value"
          class="rounded-lg border p-3 text-xs"
          :class="
            STORE.last_test_result.value.is_ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          "
        >
          <template v-if="STORE.last_test_result.value.is_ok">
            <p class="font-semibold">
              {{ t('test_ok_prefix') }} ({{ STORE.last_test_result.value.sent_at }})
            </p>
            <p class="mt-1 font-mono text-[11px]">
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

      <!-- KHỐI CHẾ ĐỘ NHÀ PHÁT TRIỂN (dev_mode=1 hoặc chế độ demo) -->
      <section
        v-if="frame_state.dev_mode || session_state.is_demo_mode"
        class="rounded-xl border border-slate-200 bg-slate-50 p-3"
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
            class="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
            @click="copyGeneratedJson()"
          >
            <Copy class="h-3 w-3" />
            {{ t('dev_copy_json') }}
          </button>
        </div>

        <pre
          v-if="is_dev_json_open"
          class="thin-scrollbar mt-2.5 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100"
        >{{ PRETTY_TOOL_JSON }}</pre>
      </section>
    </template>
  </div>
</template>
