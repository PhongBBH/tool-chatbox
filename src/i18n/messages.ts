import { computed } from 'vue'
import { useSession } from '@/app/session'
import type { SupportedLocale } from '@/types/retion'

/**
 * Từ điển song ngữ Việt / Anh cho toàn bộ màn hình cấu hình tool.
 * WHY tách riêng: đáp ứng checklist `locale=en` của RETION Config UI.
 */

const VI_MESSAGES = {
  app_title: 'Gửi tin nhắn trong tổ chức',
  app_subtitle:
    'Chọn trang và 1 hoặc nhiều nhóm/hội thoại đích. AI sẽ tự tóm tắt nội dung và bắn tin nhắn vào đúng đích đã cấu hình.',
  missing_session_title: 'Thiếu thông tin phiên làm việc',
  missing_session_desc:
    'Màn hình này chỉ hoạt động khi được nhúng bên trong màn hình Thiết lập Trợ lý ảo của RETION (thiếu access_token hoặc agent_id).',
  missing_session_demo_btn: 'Mở chế độ xem trước (dữ liệu mẫu)',
  demo_banner:
    'Đang chạy chế độ xem trước cục bộ (dữ liệu mẫu) — mọi thao tác lưu & gửi thử đều được mô phỏng, không gọi API thật.',
  not_found_title: 'Không có màn hình cho đường dẫn này',
  not_found_desc:
    'Vui lòng kiểm tra lại cấu hình config_ui_url của công cụ (đường dẫn đúng: /send-org-message).',
  go_default_route: 'Đi tới /send-org-message',

  status_ready: 'Đã cấu hình sẵn sàng',
  status_incomplete: 'Chưa cấu hình đích nhận tin',
  status_missing_secret: 'Thiếu khoá bí mật xác thực trong Trợ lý ảo',
  status_tool_not_found:
    'Không tìm thấy công cụ trong cấu hình Trợ lý ảo. Hãy kiểm tra lại workflow_name và tool_name.',
  status_secret_ok: 'Khoá bí mật đã đồng bộ',
  status_secret_missing: 'Chưa có khoá bí mật',
  status_mode_single: 'Chế độ 1 đích cố định',
  status_mode_multi: 'Chế độ nhiều đích (AI tự chọn theo quy tắc)',

  step1_title: '1. Trang gửi tin',
  step1_desc:
    'Chọn tài khoản / trang (ví dụ Zalo cá nhân của cửa hàng) dùng để gửi tin nhắn vào nhóm nội bộ.',
  org_label: 'Tổ chức',
  org_all: 'Tất cả tổ chức có quyền',
  org_search_placeholder: 'Tìm tên tổ chức...',
  org_empty: 'Không tìm thấy tổ chức phù hợp.',
  page_label: 'Trang gửi tin',
  page_search_placeholder: 'Tìm tên trang hoặc ID trang...',
  page_placeholder: 'Chọn một trang...',
  page_empty: 'Không tìm thấy trang phù hợp.',
  page_disconnected: 'Mất kết nối',
  page_change_btn: 'Đổi trang',
  page_collapse_btn: 'Thu gọn',
  page_filter_all: 'Tất cả trang',
  page_filter_group_ready: 'Zalo Cá nhân / Chat nội bộ',
  page_group_recommended: 'Gửi nhóm & nội bộ',
  page_chatwork_notice:
    'Kênh Chat nội bộ RETION hỗ trợ gửi cả Chat 1-1 nhân viên lẫn Nhóm nội bộ trong cùng tổ chức (không giới hạn 24h, không lo spam). Chỉ hiển thị các đoạn chat nội bộ bạn đã từng mở.',
  page_non_group_notice:
    'Kênh này chỉ gửi được tin 1-1 trên đúng kênh đó (không gửi chéo sang nhóm Zalo). Muốn gửi vào nhóm Zalo, hãy chọn trang Zalo Cá nhân.',
  token_ready_short: 'Xác thực gửi tin sẵn sàng',
  token_checking_short: 'Đang kiểm tra xác thực...',
  token_badge_page: 'Dùng Page update_token (khuyên dùng)',
  token_badge_org: 'Trang chưa có Page token — dùng Org Secret Key (Admin)',
  token_badge_existing: 'Đang dùng lại khoá bí mật đã lưu sẵn trong Agent',
  token_badge_missing:
    'Trang này chưa có update_token và bạn không có quyền Admin để lấy org_secret_key. Bạn có thể dán token thủ công bên dưới hoặc nhờ Admin cấp.',
  manual_token_label: 'Token xác thực thủ công (lưu vào Khoá bí mật Agent)',
  manual_token_placeholder: 'Dán update_token của trang hoặc org_secret_key...',

  step2_title: '2. Nhóm / Hội thoại nhận tin',
  step2_desc:
    'Chọn 1 đích để gửi cố định, hoặc chọn nhiều nhóm trên cùng trang để AI tự chọn đúng nhóm theo tình huống.',
  filter_group: 'Nhóm chat',
  filter_all: 'Tất cả',
  filter_inbox: 'Chat 1-1',
  conv_search_placeholder: 'Tìm tên nhóm, tên khách hàng hoặc ID...',
  conv_reload: 'Tải lại',
  conv_loading: 'Đang tải danh sách hội thoại...',
  conv_load_more: 'Tải thêm nhóm / hội thoại',
  conv_loading_more: 'Đang tải thêm...',
  conv_empty: 'Chưa có nhóm hoặc hội thoại nào khớp bộ lọc.',
  conv_select_page_first: 'Vui lòng chọn Trang gửi tin ở bước 1 trước.',
  conv_badge_group: 'Nhóm',
  conv_badge_direct: 'Chat 1-1',
  conv_selected_count: 'Đã chọn',
  conv_clear_all: 'Bỏ chọn tất cả',
  conv_limit_reached_banner:
    'Đã đạt giới hạn tối đa 5 nhóm/hội thoại trong 1 công cụ để tránh bị Zalo/nền tảng đánh spam và đảm bảo AI phản hồi nhanh.',
  conv_limit_exceeded_toast:
    'Tối đa chỉ được chọn 5 nhóm/hội thoại trong 1 công cụ để tránh rủi ro spam và quá tải lượt gọi AI.',
  conv_mixed_type_warning:
    'Trên Zalo cá nhân, 1 công cụ chỉ nên chọn nhiều đích cùng loại (toàn bộ là Nhóm hoặc toàn bộ là Chat 1-1) để cờ is_group luôn chính xác.',
  conv_anti_loop_warning:
    'Trang đích trùng với trang đang gắn Trợ lý ảo. Hãy chắc chắn đã TẮT "Cho phép trợ lý ảo trả lời trong nhóm" để tránh vòng lặp tự trả lời.',
  manual_client_title: 'Hoặc thêm nhanh bằng ID hội thoại / nhóm',
  manual_client_placeholder: 'Nhập client_id (vd: 5030376173276568940)',
  manual_client_name_placeholder: 'Tên gợi nhớ (vd: Nhóm Bếp)',
  manual_client_is_group: 'Là nhóm chat (is_group = true)',
  manual_client_add: 'Thêm đích',

  multi_rules_title: 'Cách gửi khi chọn nhiều nhóm',
  multi_rules_desc:
    'Mô tả ngắn gọn khi nào AI cần gửi tin vào từng nhóm. AI sẽ đọc mô tả này để chọn đúng client_id.',
  multi_mode_broadcast: 'Gửi đồng loạt tất cả nhóm',
  multi_mode_broadcast_desc:
    'Mặc định — không cần nhập gì thêm. Khi phát sinh thông báo, AI sẽ tự động gửi đủ vào tất cả các nhóm đã chọn bên dưới.',
  multi_mode_selective: 'Gửi chọn lọc theo tình huống',
  multi_mode_selective_desc:
    'Nhập điều kiện cho từng nhóm để AI tự phân loại gửi đúng nhóm tương ứng.',
  purpose_placeholder:
    'Ví dụ: Gửi khi khách đã chốt đặt bàn hoặc chốt món...',
  quick_rule_booking: 'Khi khách chốt đặt bàn / đặt món',
  quick_rule_support: 'Khi khách khiếu nại / cần nhân viên xử lý',
  quick_rule_ai_issue: 'Khi AI gắn thẻ hỗ trợ hoặc dừng chuyển nhân viên',
  quick_rule_broadcast: 'Gửi đồng loạt cùng các nhóm khác khi có thông báo',

  step3_triggers_title: '3. Tình huống gửi thông báo',
  step3_triggers_desc:
    'Chọn các sự kiện AI sẽ tự động gửi tin nhắn sang nhóm hoặc nhân viên nội bộ đã chọn.',
  trigger_order_label: 'Chốt / cập nhật / hủy đơn & đặt lịch',
  trigger_order_desc:
    'Gửi khi khách chốt đủ thông tin mới, nêu rõ giá trị thay đổi hoặc xác nhận hủy đơn.',
  trigger_label_label: 'Khi AI gắn thẻ cần nhân viên hỗ trợ',
  trigger_label_desc:
    'Gửi cảnh báo kèm tóm tắt ngay khi AI gắn thẻ hỗ trợ, khiếu nại hoặc xử lý chuyên sâu.',
  trigger_label_names_label: 'Tên thẻ cụ thể (không bắt buộc)',
  trigger_label_names_placeholder:
    'Ví dụ: Cần nhân viên hỗ trợ, Khiếu nại, Khách VIP',
  trigger_label_names_hint:
    'Bỏ trống để báo với mọi thẻ hỗ trợ. Nhập nhiều tên thẻ cách nhau bằng dấu phẩy.',
  trigger_stop_label: 'Khi AI dừng trả lời & chuyển nhân viên',
  trigger_stop_desc:
    'Gửi cảnh báo ngay khi AI chủ động dừng trả lời tự động để nhân viên vào tiếp quản.',
  trigger_ai_issue_note:
    'Lưu ý: Chỉ áp dụng khi AI chủ động gọi công cụ gắn thẻ hoặc dừng AI (cần bật sẵn công cụ tương ứng trong trợ lý). Lỗi hệ thống hoặc thao tác tắt AI thủ công sẽ chưa tự kích hoạt.',
  trigger_none_warning:
    'Vui lòng bật ít nhất 1 tình huống gửi thông báo trước khi lưu.',

  appendix_title: '4. Tự động đính kèm thông tin khách (không bắt buộc)',
  appendix_desc:
    'Hệ thống RETION tự điền trực tiếp từ ngữ cảnh hội thoại thật — AI không cần đoán hay bịa.',
  appendix_client_id_label: 'Đính kèm User ID khách hàng ({{ctx.client_id}})',
  appendix_chat_link_label: 'Đính kèm Link hội thoại',
  appendix_chat_link_placeholder:
    'https://retion.ai/chat/dashboard/chat?p={{ctx.page_id}}&u={{ctx.client_id}}',
  appendix_chat_link_hint:
    'Hỗ trợ biến tự động: {{ctx.page_id}}, {{ctx.client_id}}, {{ctx.org_id}}. Bạn có thể sửa lại mẫu link cho khớp giao diện chat của tổ chức.',
  appendix_client_id_desc: 'Tự gắn mã định danh khách ở cuối tin nhắn',
  appendix_chat_link_desc: 'Nhấn 1 chạm từ nhóm nội bộ để mở thẳng đoạn chat với khách',
  appendix_customize_link: 'Tuỳ chỉnh mẫu link',
  appendix_hide_link_editor: 'Ẩn mẫu link',
  preview_label: 'Xem trước tin nhắn thực tế',
  preview_to_prefix: 'Gửi tới:',
  preview_default_target: 'Nhóm nội bộ',
  preview_sent_status: 'Đã gửi',
  preview_sample_body: 'Đặt bàn mới: Anh Phong — 4 người, 19h tối nay, SĐT 0912345678.',
  preview_sample_label:
    '[CẦN HỖ TRỢ] Thẻ "{tag}" — Anh Phong cần nhân viên kiểm tra thông tin và hỗ trợ gấp.',
  preview_sample_label_default_tag: 'Cần nhân viên hỗ trợ',
  preview_sample_stop:
    '[AI TẠM DỪNG] Anh Phong yêu cầu gặp nhân viên trực tiếp để trao đổi chi tiết, mời bộ phận tiếp quản.',
  action_saved_flash: 'Đã lưu',
  summary_target_unit: 'đích nhận',
  loading_config: 'Đang tải cấu hình...',

  action_save: 'Lưu cấu hình',
  action_saving: 'Đang lưu...',
  action_sync_token: 'Đồng bộ lại token',
  action_syncing: 'Đang đồng bộ...',
  action_test_toggle: 'Gửi tin nhắn thử',

  test_panel_title: 'Kiểm thử gửi tin thực tế',
  test_panel_desc:
    'Gửi thử 1 tin nhắn qua đúng API production (n7_public) để kiểm tra đích nhận và token ngay lập tức.',
  test_target_label: 'Đích nhận thử nghiệm',
  test_message_label: 'Nội dung tin nhắn thử',
  test_default_message:
    '[RETION Test] Kiểm tra kết nối công cụ Gửi tin nhắn trong tổ chức thành công.',
  test_send_btn: 'Gửi tin thử ngay',
  test_sending: 'Đang gửi...',
  test_ok_prefix: 'Gửi thành công!',
  test_err_prefix: 'Gửi thất bại:',

  dev_panel_title: 'Chế độ nhà phát triển (dev_mode=1)',
  dev_copy_json: 'Sao chép JSON',
  dev_copied: 'Đã sao chép JSON công cụ',

  toast_save_success: 'Đã lưu cấu hình công cụ và đồng bộ khoá bí mật thành công.',
  toast_save_no_token_success:
    'Đã lưu cấu hình công cụ (giữ nguyên khoá bí mật hiện có).',
  save_reload_notice_title: 'Đã lưu cấu hình thành công!',
  save_reload_notice_desc:
    'Lưu ý tạm thời: hãy đóng và mở lại cửa sổ Trợ lý ảo (hoặc tải lại trang) trước khi bật/tắt công tắc hay chỉnh công cụ khác để màn hình bên ngoài không ghi đè lại cài đặt cũ.',
  toast_sync_success: 'Đã đồng bộ khoá bí mật vào Agent Secret Store.',
  toast_need_page_and_target: 'Vui lòng chọn Trang gửi tin và ít nhất 1 đích nhận.',
  toast_need_trigger: 'Vui lòng bật ít nhất 1 tình huống gửi thông báo.',
  toast_need_token:
    'Chưa có token xác thực cho trang này. Hãy nhập token thủ công hoặc liên hệ Admin tổ chức.',
  toast_need_purpose:
    'Khi chọn từ 2 đích trở lên, vui lòng nhập mô tả ngắn cho từng đích để AI phân biệt.',
}

const EN_MESSAGES: typeof VI_MESSAGES = {
  app_title: 'Send Message Within Organization',
  app_subtitle:
    'Choose a sender page and one or more target groups/conversations. The AI agent will summarize and deliver messages to the configured destination.',
  missing_session_title: 'Missing session context',
  missing_session_desc:
    'This screen only works when embedded inside RETION Agent Settings (missing access_token or agent_id).',
  missing_session_demo_btn: 'Open local preview (sample data)',
  demo_banner:
    'Running in local preview mode (sample data) — save and test actions are simulated without calling live RETION APIs.',
  not_found_title: 'No screen found for this route',
  not_found_desc:
    'Please verify the tool config_ui_url (expected route: /send-org-message).',
  go_default_route: 'Go to /send-org-message',

  status_ready: 'Configured & Ready',
  status_incomplete: 'Destination not configured yet',
  status_missing_secret: 'Missing secret key in Agent Secret Store',
  status_tool_not_found:
    'Could not find this tool in agent configuration. Please check workflow_name and tool_name.',
  status_secret_ok: 'Secret key synced',
  status_secret_missing: 'Secret key missing',
  status_mode_single: 'Single fixed target mode',
  status_mode_multi: 'Multi-target mode (AI picks via rules)',

  step1_title: '1. Sender Page',
  step1_desc:
    'Select the account/page (e.g., store Zalo Personal account) used to send internal notifications.',
  org_label: 'Organization',
  org_all: 'All accessible organizations',
  org_search_placeholder: 'Search organization name...',
  org_empty: 'No matching organizations found.',
  page_label: 'Sender Page',
  page_search_placeholder: 'Search page name or page ID...',
  page_placeholder: 'Select a page...',
  page_empty: 'No matching pages found.',
  page_disconnected: 'Disconnected',
  page_change_btn: 'Change page',
  page_collapse_btn: 'Collapse',
  page_filter_all: 'All pages',
  page_filter_group_ready: 'Zalo Personal / Internal Chat',
  page_group_recommended: 'Groups & Internal',
  page_chatwork_notice:
    'RETION Internal Chat supports both 1-on-1 staff chats and internal groups in the same organization (no 24h window or spam limits). Only previously opened internal chats appear below.',
  page_non_group_notice:
    'This channel only supports 1-on-1 messages on the same platform (cannot send to Zalo groups). Pick a Zalo Personal page to notify Zalo groups.',
  token_ready_short: 'Send authentication ready',
  token_checking_short: 'Checking authentication...',
  token_badge_page: 'Using Page update_token (recommended)',
  token_badge_org: 'No Page token — using Org Secret Key (Admin)',
  token_badge_existing: 'Reusing existing secret stored in Agent',
  token_badge_missing:
    'This page has no update_token and no Admin org_secret_key is available. Paste a token manually below or ask an Org Admin.',
  manual_token_label: 'Manual auth token (saved to Agent Secret Store)',
  manual_token_placeholder: 'Paste page update_token or org_secret_key...',

  step2_title: '2. Target Group / Conversation',
  step2_desc:
    'Pick 1 fixed target, or pick multiple groups on the same page so AI selects the right group based on your rules.',
  filter_group: 'Groups',
  filter_all: 'All',
  filter_inbox: 'Direct chats',
  conv_search_placeholder: 'Search group name, client name or ID...',
  conv_reload: 'Reload',
  conv_loading: 'Loading conversations...',
  conv_load_more: 'Load more conversations',
  conv_loading_more: 'Loading more...',
  conv_empty: 'No groups or conversations match your filter.',
  conv_select_page_first: 'Please select a Sender Page in step 1 first.',
  conv_badge_group: 'Group',
  conv_badge_direct: 'Direct',
  conv_selected_count: 'Selected',
  conv_clear_all: 'Clear all',
  conv_limit_reached_banner:
    'Reached the maximum limit of 5 groups/conversations per tool to avoid platform spam flags and keep AI responses fast.',
  conv_limit_exceeded_toast:
    'You can select at most 5 groups/conversations per tool to avoid spam/rate-limit risks.',
  conv_mixed_type_warning:
    'On Zalo Personal, keep all targets in one tool of the same type (all Groups or all Direct chats) so is_group stays accurate.',
  conv_anti_loop_warning:
    'Target page matches the agent page. Ensure "Allow AI to reply in groups" is turned OFF to prevent self-reply loops.',
  manual_client_title: 'Or add manually by conversation / group ID',
  manual_client_placeholder: 'Enter client_id (e.g. 5030376173276568940)',
  manual_client_name_placeholder: 'Display label (e.g. Kitchen Group)',
  manual_client_is_group: 'Is group chat (is_group = true)',
  manual_client_add: 'Add target',

  multi_rules_title: 'Delivery mode for multiple groups',
  multi_rules_desc:
    'Describe when AI should notify each group. The model reads these rules to pick the matching client_id.',
  multi_mode_broadcast: 'Broadcast to all selected groups',
  multi_mode_broadcast_desc:
    'Default — no rules required. Whenever a notification triggers, AI sends it to every selected group below.',
  multi_mode_selective: 'Route selectively by rule',
  multi_mode_selective_desc:
    'Add a short rule per group so AI picks the matching group for each situation.',
  purpose_placeholder:
    'Example: Send when customer confirms a table booking or order...',
  quick_rule_booking: 'When customer confirms booking / order',
  quick_rule_support: 'When customer complains / needs human help',
  quick_rule_ai_issue: 'When AI adds support tag or pauses for handoff',
  quick_rule_broadcast: 'Send alongside other groups whenever notified',

  step3_triggers_title: '3. Notification Triggers',
  step3_triggers_desc:
    'Choose which events prompt the AI to automatically notify your selected internal group or staff.',
  trigger_order_label: 'Order / booking confirmed, updated, or cancelled',
  trigger_order_desc:
    'Send when a customer confirms complete details, gives a concrete update, or cancels.',
  trigger_label_label: 'When AI applies a human-support tag',
  trigger_label_desc:
    'Send an alert with a summary as soon as AI tags a conversation as needing staff support.',
  trigger_label_names_label: 'Specific tag names (optional)',
  trigger_label_names_placeholder:
    'e.g. Needs Human Support, Complaint, VIP',
  trigger_label_names_hint:
    'Leave empty to trigger on any support tag. Separate multiple tag names with commas.',
  trigger_stop_label: 'When AI pauses & hands off to staff',
  trigger_stop_desc:
    'Send an alert immediately when AI actively stops replying so a staff member can take over.',
  trigger_ai_issue_note:
    'Note: Works when AI actively invokes a tagging or stop-AI tool (ensure those tools are enabled on this agent). System errors or manual AI pauses do not trigger this tool.',
  trigger_none_warning:
    'Please enable at least 1 notification trigger before saving.',

  appendix_title: '4. Auto-append customer info (optional)',
  appendix_desc:
    'Filled automatically by RETION Harness from real conversation context — the AI never guesses.',
  appendix_client_id_label: 'Append customer User ID ({{ctx.client_id}})',
  appendix_chat_link_label: 'Append conversation link',
  appendix_chat_link_placeholder:
    'https://retion.ai/chat/dashboard/chat?p={{ctx.page_id}}&u={{ctx.client_id}}',
  appendix_chat_link_hint:
    'Supported placeholders: {{ctx.page_id}}, {{ctx.client_id}}, {{ctx.org_id}}. Adjust the URL template if needed.',
  appendix_client_id_desc: 'Automatically appends customer ID at the end of the message',
  appendix_chat_link_desc: 'One-click shortcut from the internal group directly to the chat',
  appendix_customize_link: 'Customize link template',
  appendix_hide_link_editor: 'Hide link template',
  preview_label: 'Live message preview',
  preview_to_prefix: 'To:',
  preview_default_target: 'Internal group',
  preview_sent_status: 'Delivered',
  preview_sample_body: 'New booking: Alex — 4 guests, 7:00 PM tonight, Tel 0912345678.',
  preview_sample_label:
    '[NEEDS SUPPORT] Tag "{tag}" — Alex needs staff assistance to verify details urgently.',
  preview_sample_label_default_tag: 'Needs Human Support',
  preview_sample_stop:
    '[AI PAUSED] Alex requested a live staff member to discuss specific details; ready for takeover.',
  action_saved_flash: 'Saved',
  summary_target_unit: 'targets',
  loading_config: 'Loading configuration...',

  action_save: 'Save Configuration',
  action_saving: 'Saving...',
  action_sync_token: 'Sync Token',
  action_syncing: 'Syncing...',
  action_test_toggle: 'Send Test Message',

  test_panel_title: 'Live Test Send',
  test_panel_desc:
    'Send a real test message through the exact production API (n7_public) to verify destination and token immediately.',
  test_target_label: 'Test Destination',
  test_message_label: 'Test Message Content',
  test_default_message:
    '[RETION Test] Internal organization message tool connection verified.',
  test_send_btn: 'Send Test Now',
  test_sending: 'Sending...',
  test_ok_prefix: 'Sent successfully!',
  test_err_prefix: 'Send failed:',

  dev_panel_title: 'Developer Mode (dev_mode=1)',
  dev_copy_json: 'Copy JSON',
  dev_copied: 'Tool JSON copied to clipboard',

  toast_save_success: 'Configuration saved and secret synced successfully.',
  toast_save_no_token_success:
    'Configuration saved (kept existing secret key).',
  save_reload_notice_title: 'Configuration saved!',
  save_reload_notice_desc:
    'Note: please close and reopen the Virtual Assistant dialog (or reload the page) before toggling switches or editing other tools so the outer screen does not overwrite this configuration.',
  toast_sync_success: 'Secret key synced to Agent Secret Store.',
  toast_need_page_and_target:
    'Please select a Sender Page and at least 1 destination.',
  toast_need_trigger: 'Please enable at least 1 notification trigger.',
  toast_need_token:
    'No auth token available for this page. Paste one manually or contact an Org Admin.',
  toast_need_purpose:
    'When selecting 2 or more destinations, please add a short rule for each one.',
}

const MESSAGES_BY_LOCALE: Record<SupportedLocale, typeof VI_MESSAGES> = {
  vi: VI_MESSAGES,
  en: EN_MESSAGES,
}

/** Khoá chuỗi hợp lệ của bộ từ điển i18n */
export type MessageKey = keyof typeof VI_MESSAGES

/** Composable lấy bộ chuỗi dịch theo `session.locale` */
export function useI18n() {
  const { session_state } = useSession()
  const CURRENT_DICT = computed(
    () => MESSAGES_BY_LOCALE[session_state.value.locale] || VI_MESSAGES,
  )

  /** Tra cứu chuỗi dịch theo khoá */
  function t(message_key: MessageKey): string {
    return CURRENT_DICT.value[message_key]
  }

  return {
    locale: computed(() => session_state.value.locale),
    t,
  }
}
