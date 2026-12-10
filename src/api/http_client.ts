import { getAccessToken } from '@/app/session'

/**
 * Tầng HTTP nhẹ chuyên gọi API backend RETION.
 *
 * WHY không gắn tiền tố `Bearer `:
 * Middleware `checkAuthorization` và `checkPageSecretKey` của RETION đọc trực tiếp
 * `req.headers.authorization` rồi verify JWT / so khớp secret thô không tách `Bearer `.
 */

/** Thời gian chờ mặc định cho mỗi request HTTP (ms) */
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000
/** Mã HTTP biên dưới của phản hồi thành công */
const HTTP_SUCCESS_MIN = 200
/** Mã HTTP biên trên của phản hồi thành công */
const HTTP_SUCCESS_MAX = 299

/** Khuôn chuẩn phản hồi từ các service buddha-core của RETION */
interface IBuddhaEnvelope<T> {
  code?: number
  data?: T
  message?: string
  mean?: string
  payload?: unknown
  trace_id?: string
}

/** Tuỳ chọn cho một lượt gọi HTTP tới RETION */
export interface IApiRequestOptions {
  /** Đường dẫn đầy đủ của endpoint */
  url: string
  /** Phương thức HTTP (mặc định POST) */
  method?: 'GET' | 'POST'
  /** Payload JSON gửi đi */
  body?: Record<string, unknown>
  /** Ghi đè giá trị header Authorization (vd dùng update_token khi gọi n7_public) */
  authorization_override?: string
  /** Thời gian chờ tối đa (ms) */
  timeout_ms?: number
}

/** Lỗi chuẩn hoá khi API RETION trả lỗi HTTP hoặc lỗi nghiệp vụ */
export class ApiHttpError extends Error {
  /** Mã HTTP nhận được (0 nếu lỗi mạng / timeout) */
  public readonly HTTP_STATUS: number
  /** Mã lỗi nghiệp vụ từ backend (vd COMMON.ACCESS_DENIED) */
  public readonly ERROR_CODE: string
  /** Mã truy vết log backend (nếu có) */
  public readonly TRACE_ID?: string
  /** Dữ liệu phản hồi thô phục vụ gỡ lỗi */
  public readonly RAW_PAYLOAD?: unknown

  constructor(
    error_message: string,
    http_status: number,
    error_code = 'API_ERROR',
    trace_id?: string,
    raw_payload?: unknown,
  ) {
    super(error_message)
    this.name = 'ApiHttpError'
    this.HTTP_STATUS = http_status
    this.ERROR_CODE = error_code
    this.TRACE_ID = trace_id
    this.RAW_PAYLOAD = raw_payload
  }
}

/**
 * Gửi request JSON tới backend RETION và tự mở vỏ `{ code, data }` của buddha-core.
 */
export async function retionRequest<T>(options: IApiRequestOptions): Promise<T> {
  const AUTH_VALUE =
    options.authorization_override !== undefined
      ? options.authorization_override
      : getAccessToken()

  const ABORT_CONTROLLER = new AbortController()
  const TIMEOUT_MS = options.timeout_ms || DEFAULT_REQUEST_TIMEOUT_MS
  const TIMEOUT_HANDLE = window.setTimeout(
    () => ABORT_CONTROLLER.abort(),
    TIMEOUT_MS,
  )

  try {
    const HEADERS: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (AUTH_VALUE) HEADERS.Authorization = AUTH_VALUE

    const RESPONSE = await window.fetch(options.url, {
      method: options.method || 'POST',
      headers: HEADERS,
      body:
        options.method === 'GET'
          ? undefined
          : JSON.stringify(options.body || {}),
      signal: ABORT_CONTROLLER.signal,
    })

    const RAW_TEXT = await RESPONSE.text()
    let parsed_json: IBuddhaEnvelope<T> | undefined
    if (RAW_TEXT) {
      try {
        parsed_json = JSON.parse(RAW_TEXT) as IBuddhaEnvelope<T>
      } catch (e) {
        parsed_json = undefined
      }
    }

    const IS_HTTP_OK =
      RESPONSE.status >= HTTP_SUCCESS_MIN && RESPONSE.status <= HTTP_SUCCESS_MAX
    const ENVELOPE_CODE = parsed_json?.code
    const IS_ENVELOPE_ERROR =
      typeof ENVELOPE_CODE === 'number' &&
      (ENVELOPE_CODE < HTTP_SUCCESS_MIN || ENVELOPE_CODE > HTTP_SUCCESS_MAX)

    if (!IS_HTTP_OK || IS_ENVELOPE_ERROR) {
      const READABLE_MESSAGE =
        parsed_json?.mean ||
        parsed_json?.message ||
        (typeof parsed_json?.payload === 'string' ? parsed_json.payload : '') ||
        `HTTP ${RESPONSE.status}`
      throw new ApiHttpError(
        READABLE_MESSAGE,
        RESPONSE.status,
        parsed_json?.message || `HTTP_${RESPONSE.status}`,
        parsed_json?.trace_id,
        parsed_json ?? RAW_TEXT,
      )
    }

    // Các endpoint buddha-core trả { code: 200, data: ... }; fallback về chính object nếu không bọc vỏ
    if (parsed_json && Object.prototype.hasOwnProperty.call(parsed_json, 'data'))
      return parsed_json.data as T

    return parsed_json as T
  } catch (e) {
    if (e instanceof ApiHttpError) throw e
    if (e instanceof DOMException && e.name === 'AbortError')
      throw new ApiHttpError('Request timeout', 408, 'REQUEST_TIMEOUT')
    throw new ApiHttpError(
      e instanceof Error ? e.message : 'Network error',
      0,
      'NETWORK_ERROR',
    )
  } finally {
    window.clearTimeout(TIMEOUT_HANDLE)
  }
}
