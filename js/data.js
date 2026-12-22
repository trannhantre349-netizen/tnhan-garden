/* TNhan Garden v3 - Dữ liệu mẫu ban đầu (26 thẻ mẹo thực tế) */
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
  },
  {
    id: "tip-excel-proper-trim",
    title: "Tách chữ & chuẩn hóa tiếng Việt (TRIM + PROPER)",
    category: "Excel & Office",
    content: "Xử lý khoảng trắng thừa đầu/cuối ô và viết hoa chữ cái đầu của từng từ (họ tên, địa chỉ) một cách nhất quán mà không cần sửa tay.",
    code: "=PROPER(TRIM(A2))",
    tags: ["Excel", "Hàm", "Chuẩn hóa", "Văn bản"],
    pinned: false,
    createdAt: 1704103200000,
    updatedAt: 1704103200000
  },
  {
    id: "tip-excel-leading-zero",
    title: "Giữ số 0 ở đầu (SĐT / Mã nhân viên / CCCD)",
    category: "Excel & Office",
    content: "Excel mặc định nuốt số 0 đứng đầu khi nhập dữ liệu dạng số. Đặt dấu nháy đơn trước giá trị hoặc ép định dạng chuỗi để giữ nguyên số 0.",
    code: "'0901234567   hoặc   =TEXT(A2, \"0000000000\")",
    tags: ["Excel", "Số 0", "Định dạng", "Dữ liệu"],
    pinned: false,
    createdAt: 1704106800000,
    updatedAt: 1704106800000
  },
  {
    id: "tip-excel-paste-values",
    title: "Chốt công thức thành giá trị tĩnh cực nhanh",
    category: "Excel & Office",
    content: "Khi không cần công thức tính toán nữa, copy ô rồi dán đặc biệt chỉ lấy giá trị (Value) để cố định kết quả, giảm dung lượng file và tránh lỗi tham chiếu vòng.",
    code: "Ctrl + C  ➔  Ctrl + Alt + V  ➔  V  ➔  Enter",
    tags: ["Excel", "Paste Values", "Phím tắt", "Công thức"],
    pinned: false,
    createdAt: 1704110400000,
    updatedAt: 1704110400000
  },
  {
    id: "tip-excel-ctrl-end",
    title: "Soi nhanh ô cuối cùng gây phình file Excel",
    category: "Excel & Office",
    content: "File Excel nặng bất thường thường do có định dạng/dữ liệu ẩn ở các dòng cột xa. Nhấn Ctrl + End để xem Excel đang 'nhớ' tới ô nào, xóa phần thừa rồi lưu lại.",
    code: "Ctrl + End  ➔  xóa dòng/cột trống thừa  ➔  Ctrl + S",
    tags: ["Excel", "Tối ưu", "File nặng", "Phím tắt"],
    pinned: false,
    createdAt: 1704114000000,
    updatedAt: 1704114000000
  },
  {
    id: "tip-ps-network-reset",
    title: "Xả cache DNS & làm mới IP mạng (Windows)",
    category: "PowerShell & CMD",
    content: "Chuỗi lệnh chuẩn để giải phóng IP cũ, xóa cache phân giải tên miền và nhận địa chỉ IP mới từ DHCP khi mạng bị lỗi hoặc đổi router.",
    code: "ipconfig /flushdns && ipconfig /release && ipconfig /renew",
    tags: ["CMD", "DNS", "DHCP", "Mạng"],
    pinned: false,
    createdAt: 1704117600000,
    updatedAt: 1704117600000
  },
  {
    id: "tip-ps-spooler-reset",
    title: "Khởi động lại dịch vụ máy in (Print Spooler) khi kẹt lệnh",
    category: "PowerShell & CMD",
    content: "Bản PowerShell (chạy quyền Admin) xóa sạch hàng đợi lệnh in bị lỗi trong thư mục spool rồi khởi động lại dịch vụ in.",
    code: "Stop-Service Spooler -Force; Remove-Item \"$env:SystemRoot\\System32\\spool\\PRINTERS\\*\" -Force -ErrorAction SilentlyContinue; Start-Service Spooler",
    tags: ["PowerShell", "Máy in", "Spooler", "Admin"],
    pinned: false,
    createdAt: 1704121200000,
    updatedAt: 1704121200000
  },
  {
    id: "tip-ps-service-restart",
    title: "Kiểm tra trạng thái dịch vụ & khởi động lại (Service)",
    category: "PowerShell & CMD",
    content: "Cú pháp gọn để kiểm tra trạng thái hiện tại và ép khởi động lại một dịch vụ Windows bất kỳ khi nó bị treo hoặc không phản hồi.",
    code: "Get-Service -Name \"Spooler\" | Restart-Service -Force",
    tags: ["PowerShell", "Service", "Windows", "Quản trị"],
    pinned: false,
    createdAt: 1704124800000,
    updatedAt: 1704124800000
  },
  {
    id: "tip-ps-system-info",
    title: "Kiểm tra thông tin hệ thống & ổ đĩa nhanh",
    category: "PowerShell & CMD",
    content: "Lấy nhanh tên máy, phiên bản Windows và kiến trúc hệ điều hành — hữu ích khi cần cung cấp thông tin máy cho bộ phận IT hoặc ghi chú cấu hình.",
    code: "Get-ComputerInfo | Select CsName, WindowsProductName, OsArchitecture",
    tags: ["PowerShell", "Hệ thống", "Thông tin máy", "IT"],
    pinned: false,
    createdAt: 1704128400000,
    updatedAt: 1704128400000
  },
  {
    id: "tip-printer-port-check",
    title: "Liệt kê & kiểm tra cổng máy in TCP/IP (PowerShell)",
    category: "Máy in & Mạng",
    content: "Xem toàn bộ cổng kết nối máy in đang cấu hình trong Windows kèm địa chỉ IP máy chủ in và số cổng (thường là 9100), giúp đối chiếu khi máy in 'mất kết nối'.",
    code: "Get-PrinterPort | Select Name, PrinterHostAddress, PortNumber",
    tags: ["PowerShell", "Máy in", "TCP/IP", "Cổng"],
    pinned: false,
    createdAt: 1704132000000,
    updatedAt: 1704132000000
  },
  {
    id: "tip-printer-test-conn",
    title: "Test kết nối tới cổng mạng cụ thể (không cần telnet)",
    category: "Máy in & Mạng",
    content: "Kiểm tra xem thiết bị mạng (máy in, router, server) có đang mở cổng dịch vụ mong muốn hay không — thay thế hoàn toàn telnet trên Windows hiện đại.",
    code: "Test-NetConnection -ComputerName 192.168.1.1 -Port 9100",
    tags: ["PowerShell", "Mạng", "Test-NetConnection", "Cổng"],
    pinned: false,
    createdAt: 1704135600000,
    updatedAt: 1704135600000
  },
  {
    id: "tip-printer-safe-mode",
    title: "Mở nhanh chế độ an toàn Word/Excel khi treo Add-in",
    category: "Máy in & Mạng",
    content: "Khi Office bị treo hoặc crash do Add-in bên thứ ba, mở chế độ Safe Mode để cô lập nguyên nhân và tiếp tục làm việc tạm thời.",
    code: "winword /safe   |   excel /safe",
    tags: ["Office", "Safe Mode", "Add-in", "Phím tắt"],
    pinned: false,
    createdAt: 1704139200000,
    updatedAt: 1704139200000
  },
  {
    id: "tip-printer-mac-ip",
    title: "Kiểm tra nhanh tên máy, IP nội bộ & MAC",
    category: "Máy in & Mạng",
    content: "Lệnh CMD cổ điển liệt kê toàn bộ card mạng kèm địa chỉ IP và địa chỉ MAC vật lý — thông tin cần thiết khi đăng ký thiết bị với quản trị mạng.",
    code: "getmac /v /fo list",
    tags: ["CMD", "MAC", "IP", "Mạng"],
    pinned: false,
    createdAt: 1704142800000,
    updatedAt: 1704142800000
  },
  {
    id: "tip-life-202020",
    title: "Quy tắc 20-20-20 bảo vệ mắt khi ngồi máy tính",
    category: "Đời sống",
    content: "Cứ mỗi 20 phút làm việc trước màn hình, hãy nhìn xa vào một điểm cách khoảng 6 mét (20 feet) trong 20 giây để giảm mỏi mắt và khô mắt.",
    code: "20 phút làm  ➔  nhìn xa 6m trong 20 giây  ➔  chớp mắt đều",
    tags: ["Sức khỏe", "Mắt", "Nghỉ ngơi", "Thói quen"],
    pinned: false,
    createdAt: 1704146400000,
    updatedAt: 1704146400000
  },
  {
    id: "tip-life-503020",
    title: "Quy tắc 50/30/20 quản lý chi tiêu cá nhân",
    category: "Đời sống",
    content: "Phương pháp phân bổ thu nhập đơn giản: 50% cho nhu cầu thiết yếu (ăn, ở, đi lại), 30% cho mong muốn (giải trí, mua sắm), 20% cho tiết kiệm và dự phòng.",
    code: "50% thiết yếu  |  30% mong muốn  |  20% tiết kiệm",
    tags: ["Tài chính", "Tiết kiệm", "Ngân sách", "Kế hoạch"],
    pinned: false,
    createdAt: 1704150000000,
    updatedAt: 1704150000000
  },
  {
    id: "tip-life-checklist",
    title: "Checklist nhanh trước khi rời nhà / đi công tác",
    category: "Đời sống",
    content: "Những việc nhỏ hay bị quên nhưng gây hậu quả lớn: ngắt điện các thiết bị nguy hiểm, khóa van gas/nước, kiểm tra cửa sổ và mang đủ giấy tờ, sạc dự phòng.",
    code: "☐ Rút điện bàn ủi/ấm đun  ☐ Khóa van gas/nước\n☐ Kiểm tra cửa sổ/khóa cửa  ☐ Sạc dự phòng & mang giấy tờ",
    tags: ["Checklist", "An toàn", "Thói quen", "Công tác"],
    pinned: false,
    createdAt: 1704153600000,
    updatedAt: 1704153600000
  },
  {
    id: "tip-life-browser-keys",
    title: "Phím tắt trình duyệt cứu nguy cực tiện",
    category: "Đời sống",
    content: "Bộ ba phím tắt cứu cánh khi làm việc trên web: mở lại tab đóng nhầm, mở cửa sổ ẩn danh nhanh và nhảy thẳng lên thanh địa chỉ để gõ link mới.",
    code: "Ctrl + Shift + T  (mở lại tab vừa đóng)\nCtrl + Shift + N  (cửa sổ ẩn danh)\nCtrl + L         (nhảy lên thanh địa chỉ)",
    tags: ["Phím tắt", "Trình duyệt", "Mẹo", "Web"],
    pinned: false,
    createdAt: 1704157200000,
    updatedAt: 1704157200000
  }
];

// Xuất ra phạm vi toàn cục an toàn
window.DEFAULT_TIPS = DEFAULT_TIPS;
