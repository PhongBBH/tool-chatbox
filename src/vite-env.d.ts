/// <reference types="vite/client" />

/** Khai báo kiểu biến môi trường Vite dùng trong src/app/hosts.ts */
interface ImportMetaEnv {
  readonly VITE_HOST_N4_SERVICE?: string
  readonly VITE_HOST_HARNESS_SERVICE?: string
  readonly VITE_HOST_HARNESS_LLM?: string
  readonly VITE_HOST_BILLING?: string
  readonly VITE_HOST_PUBLIC_SEND?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
