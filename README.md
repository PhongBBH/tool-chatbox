# tool-config-chatbox

Ứng dụng **Config UI (iframe)** độc lập (Vue 3 + Vite + TypeScript + Tailwind CSS) cho công cụ **Gửi tin nhắn trong tổ chức** trên RETION Agent Settings.

## Tính năng chính
- **Tích hợp chuẩn iframe RETION:**
  - Tự động đọc `access_token`, `page_id`, `agent_id`, `workflow_name`, `tool_name`, `locale`, `dev_mode` từ URL trang cha.
  - Lưu phiên vào `sessionStorage` (cô lập từng tab) và xoá ngay `access_token` khỏi URL.
  - Báo chiều cao nội dung về trang cha qua `postMessage` (`retion:tool-config-ui:height`).
- **Hỗ trợ cả 1 đích cố định & nhiều nhóm trên cùng 1 trang:**
  - Chọn 1 đích → lưu cứng `client_id` trong `request.body`.
  - Chọn >= 2 nhóm trên cùng 1 trang → cho nhập quy tắc *"Khi nào gửi vào nhóm này?"*, tự động sinh `enum` + mô tả vào `params.properties.client_id`.
- **Không cần viết thêm API Backend mới:**
  - Gọi trực tiếp các API hiện có của RETION (`n4_service`, `billing`, `harness_service`, `harness_secret`, `n7_public`).
  - Tự động đồng bộ `update_token` (hoặc `org_secret_key` nếu là Admin) vào **Agent Secret Store** (`ORG_MSG_TOKEN_<page_id>`) chỉ cho phép domain `chatbox-public-v2.botbanhang.vn`.
  - Hỗ trợ **Gửi tin nhắn thử** trực tiếp tới nhóm nhận.

## Chạy thử trên máy (Local)
```bash
npm install
npm run dev
```
- Mở trực tiếp `http://localhost:5179/send-org-message`: hiện màn hình **Thiếu thông tin phiên làm việc** (đúng chuẩn bảo mật RETION, không gọi API).
- Mở `http://localhost:5179/send-org-message?demo=1` (hoặc bấm nút **Mở chế độ xem trước**): kiểm thử toàn bộ giao diện bằng dữ liệu mẫu.

## Deploy lên Vercel
1. Đẩy thư mục `tool-config-chatbox` lên GitHub (hoặc chạy `npx vercel` trực tiếp trong thư mục này).
2. Import vào Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
3. Không cần cấu hình thêm biến môi trường (đã mặc định trỏ các host production RETION; xem `.env.example` nếu muốn trỏ staging).
4. Sau khi có domain HTTPS (vd `https://tool-config-chatbox.vercel.app`), dán vào trường `config.config_ui_url` trong JSON tool trên Market:
```json
"config_ui_url": "https://tool-config-chatbox.vercel.app/send-org-message"
```
