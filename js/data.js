/* TNhan Garden v1 - Dữ liệu mẫu ban đầu (10 thẻ mẹo thực tế) */
const DEFAULT_TIPS = [
  {
    id: "tip-excel-xlookup",
    title: "XLOOKUP thay thế VLOOKUP linh hoạt",
    category: "Excel & Office",
    content: "Hàm dò tìm thế hệ mới cho phép tìm dữ liệu sang cả bên trái lẫn bên phải mà không cần sắp xếp bảng, tích hợp sẵn giá trị mặc định khi không tìm thấy.",
    code: "=XLOOKUP(E2, A2:A100, C2:C100, \"Không tìm thấy\", 0)",
    tags: ["Excel", "XLOOKUP", "Hàm", "Office"],
    pinned: true,
    createdAt: 1704067200000,
    updatedAt: 1704067200000
  },
  {
    id: "tip-ps-port",
    title: "Tìm tiến trình đang chiếm dụng cổng mạng (Port)",
    category: "PowerShell & CMD",
    content: "Xác định nhanh mã định danh tiến trình (PID) nào đang lắng nghe hoặc chiếm giữ port mạng khi gặp lỗi EADDRINUSE hoặc xung đột dịch vụ.",
    code: "Get-NetTCPConnection -LocalPort 8080 | Select-Object OwningProcess, State",
    tags: ["PowerShell", "Port", "Network", "PID"],
    pinned: true,
    createdAt: 1704070800000,
    updatedAt: 1704070800000
  },
  {
    id: "tip-printer-spooler",
    title: "Khởi động lại Print Spooler khi kẹt lệnh in",
    category: "Máy in & Mạng",
    content: "Dừng dịch vụ in Spooler của Windows, xóa sạch toàn bộ file lệnh in bị lỗi đang tắc nghẽn trong hàng đợi hệ thống, sau đó khởi động lại dịch vụ.",
    code: "net stop spooler && del /Q /F %systemroot%\\system32\\spool\\printers\\* && net start spooler",
    tags: ["Máy in", "Print Spooler", "CMD", "Kẹt lệnh"],
    pinned: false,
    createdAt: 1704074400000,
    updatedAt: 1704074400000
  },
  {
    id: "tip-excel-flashfill",
    title: "Tách họ tên nhanh bằng Flash Fill",
    category: "Excel & Office",
    content: "Gõ mẫu kết quả mong muốn ở dòng đầu tiên, sau đó nhấn phím tắt để Excel tự động học quy luật và điền tự động cho toàn bộ danh sách còn lại.",
    code: "Ctrl + E",
    tags: ["Excel", "Phím tắt", "Flash Fill", "Tách cột"],
    pinned: false,
    createdAt: 1704078000000,
    updatedAt: 1704078000000
  },
  {
    id: "tip-ps-flushdns",
    title: "Xóa sạch bộ đệm phân giải DNS (Flush DNS)",
    category: "PowerShell & CMD",
    content: "Làm mới bộ nhớ đệm DNS Client khi website hoặc máy chủ vừa đổi IP mà máy tính của bạn vẫn trỏ về địa chỉ IP cũ gây lỗi không truy cập được.",
    code: "ipconfig /flushdns",
    tags: ["CMD", "DNS", "Mạng", "Troubleshoot"],
    pinned: false,
    createdAt: 1704081600000,
    updatedAt: 1704081600000
  },
  {
    id: "tip-printer-ping",
    title: "Kiểm tra độ trễ và mất gói mạng tới Gateway",
    category: "Máy in & Mạng",
    content: "Gửi 10 gói tin kiểm tra kết nối tới địa chỉ Router/Gateway cục bộ để đánh giá độ ổn định và tỉ lệ rớt gói tin (Packet Loss).",
    code: "Test-Connection -TargetName 192.168.1.1 -Count 10",
    tags: ["Mạng", "Ping", "PowerShell", "Gateway"],
    pinned: false,
    createdAt: 1704085200000,
    updatedAt: 1704085200000
  },
  {
    id: "tip-excel-f4",
    title: "Chuyển nhanh kiểu tham chiếu ô (F4)",
    category: "Excel & Office",
    content: "Khi viết công thức, đặt con trỏ tại tọa độ ô và nhấn phím F4 để xoay vòng giữa tham chiếu tuyệt đối ($A$1), cố định dòng (A$1), cố định cột ($A1) và tương đối (A1).",
    code: "F4 (hoặc Fn + F4 trên laptop)",
    tags: ["Excel", "Công thức", "Phím tắt", "Tham chiếu"],
    pinned: false,
    createdAt: 1704088800000,
    updatedAt: 1704088800000
  },
  {
    id: "tip-ps-ip",
    title: "Liệt kê danh sách IPv4 card mạng đang kích hoạt",
    category: "PowerShell & CMD",
    content: "Hiển thị gọn gàng danh sách các adapter mạng vật lý kèm địa chỉ IP nội bộ tương ứng, tự động loại trừ các giao diện ảo loopback.",
    code: "Get-NetIPAddress -AddressFamily IPv4 | Where-Object InterfaceAlias -notlike \"*Loopback*\" | Format-Table InterfaceAlias, IPAddress",
    tags: ["PowerShell", "IP", "Mạng", "Adapter"],
    pinned: false,
    createdAt: 1704092400000,
    updatedAt: 1704092400000
  },
  {
    id: "tip-printer-dialog",
    title: "Mở nhanh cửa sổ Devices and Printers truyền thống",
    category: "Máy in & Mạng",
    content: "Nhấn tổ hợp phím Win + R rồi gõ lệnh để truy cập trực tiếp bảng điều khiển máy in & thiết bị ngoại vi cổ điển của Windows, dễ cấu hình IP và driver hơn.",
    code: "control printers",
    tags: ["Windows", "Máy in", "Run", "Phím tắt"],
    pinned: false,
    createdAt: 1704096000000,
    updatedAt: 1704096000000
  },
  {
    id: "tip-life-pomodoro",
    title: "Kỹ thuật Pomodoro duy trì năng lượng làm việc",
    category: "Đời sống",
    content: "Phương pháp quản lý thời gian giúp não bộ duy trì trạng thái tập trung cao độ mà không bị quá tải: 25 phút làm việc chuyên chú, 5 phút nghỉ ngắn. Sau 4 chu kỳ thì nghỉ dài 15-30 phút.",
    code: "25 phút tập trung ➔ 5 phút giải lao ➔ Lặp lại 4 lần ➔ Nghỉ dài 20 phút",
    tags: ["Đời sống", "Năng suất", "Pomodoro", "Sức khỏe"],
    pinned: false,
    createdAt: 1704099600000,
    updatedAt: 1704099600000
  }
];

// Xuất ra phạm vi toàn cục an toàn
window.DEFAULT_TIPS = DEFAULT_TIPS;
