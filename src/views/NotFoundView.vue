<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
import { useI18n } from '@/i18n/messages'

const { t } = useI18n()
</script>

<template>
  <div
    class="mx-auto my-6 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm"
  >
    <div
      class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500"
    >
      <Compass class="h-5 w-5" />
    </div>
    <h1 class="text-sm font-semibold text-slate-900">
      {{ t('not_found_title') }}
    </h1>
    <p class="mt-1 text-xs text-slate-500">
      {{ t('not_found_desc') }}
    </p>
    <RouterLink
      to="/send-org-message"
      class="mt-4 inline-flex items-center rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
    >
      {{ t('go_default_route') }}
    </RouterLink>
  </div>
</template>
