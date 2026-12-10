<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, Lock, X } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { reportToolConfigUiHeight } from '@/app/iframe_height'
import { useSession } from '@/app/session'
import { useToast } from '@/composables/use_toast'
import { useI18n } from '@/i18n/messages'

const { HAS_SESSION, enableDemoPreview } = useSession()
const { toast_records, dismissToast } = useToast()
const { t } = useI18n()

const root_element = useTemplateRef<HTMLElement>('root_el')
let stop_height_observer: () => void = () => {}

onMounted(() => {
  if (root_element.value)
    stop_height_observer = reportToolConfigUiHeight(root_element.value)
})

onBeforeUnmount(() => {
  stop_height_observer()
})
</script>

<template>
  <!--
    WHY đo phần tử <main> này thay vì body/documentElement:
    Chiều cao thẻ <main> co giãn đúng bằng nội dung thực, giúp iframe trên RETION tăng và giảm chiều cao chính xác.
  -->
  <main ref="root_el" class="w-full bg-white p-2 sm:p-3">
    <RouterView v-if="HAS_SESSION" />

    <!-- Trạng thái chặn thiếu phiên theo đúng checklist RETION (không gọi bất kỳ API nào) -->
    <div
      v-else
      class="mx-auto my-6 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm"
    >
      <div
        class="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600"
      >
        <Lock class="h-5 w-5" />
      </div>
      <h1 class="text-sm font-semibold text-slate-900">
        {{ t('missing_session_title') }}
      </h1>
      <p class="mt-1.5 text-xs leading-relaxed text-slate-500">
        {{ t('missing_session_desc') }}
      </p>
      <button
        type="button"
        class="mt-4 inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
        @click="enableDemoPreview()"
      >
        {{ t('missing_session_demo_btn') }}
      </button>
    </div>

    <!-- Thông báo nhanh nội bộ nằm gọn trong luồng hiển thị -->
    <div
      v-if="toast_records.length"
      class="pointer-events-none fixed bottom-3 right-3 z-50 flex max-w-sm flex-col gap-2"
    >
      <div
        v-for="toast_entry in toast_records"
        :key="toast_entry.id"
        class="pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs shadow-lg"
        :class="{
          'border-emerald-200 bg-emerald-50 text-emerald-900':
            toast_entry.variant === 'success',
          'border-rose-200 bg-rose-50 text-rose-900':
            toast_entry.variant === 'error',
          'border-amber-200 bg-amber-50 text-amber-900':
            toast_entry.variant === 'warning',
          'border-blue-200 bg-blue-50 text-blue-900':
            toast_entry.variant === 'info',
        }"
      >
        <CheckCircle2
          v-if="toast_entry.variant === 'success'"
          class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
        />
        <AlertCircle
          v-else-if="toast_entry.variant === 'error' || toast_entry.variant === 'warning'"
          class="mt-0.5 h-4 w-4 shrink-0"
          :class="
            toast_entry.variant === 'error' ? 'text-rose-600' : 'text-amber-600'
          "
        />
        <Info v-else class="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span class="flex-1 leading-relaxed">{{ toast_entry.message }}</span>
        <button
          type="button"
          class="rounded p-0.5 opacity-60 hover:opacity-100"
          @click="dismissToast(toast_entry.id)"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  </main>
</template>
