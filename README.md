# Nghệ An Taxi

Lái taxi điện qua Vinh, Cửa Lò và bờ sông Lam. three.js (WebGL2) + Vite, JavaScript thuần.

## Chạy
    npm install
    npm run dev        # chơi ngay
    npm run build      # bản tĩnh trong dist/, đường dẫn tương đối (cần một host hoặc `npm run preview`)
    npm run single     # nghe-an-taxi.html, mở trực tiếp bằng trình duyệt
    npm run assets     # (tuỳ chọn) tải texture + HDRI thật từ Poly Haven
    npm test           # kiểm tra giao thông không chồng lên nhau
    npm run shot       # chụp 4 cảnh, ngang và dọc, vào shots/

## Phím
Mũi tên / WASD lái · P đổi cảnh · T trước/sau · F tự lái · M âm thanh · H ẩn nút · cách: còi ·
1 2 3 4 5 6 7 8 9 0 - = bật tắt 12 kỹ thuật.

## Những lựa chọn tự quyết
- Poly Haven bị chặn trong môi trường dựng game, nên texture (9 lớp) và trời được sinh bằng code.
  `npm run assets` tải ảnh thật; game tự dùng nếu có (phần này CHƯA được chạy thử). `npm run single` không gói các ảnh này.
- Không có thư mục models/ kèm .glb, nên mọi mô hình dựng bằng code. Chưa có đền Cuông, làng Sen, đảo Lan Châu chi tiết, cảng Cửa Lò.
- Một đoạn lặp dài 240 m. Cổng chợ, chữ CỬA LÒ, quảng trường, cầu Bến Thủy xuất hiện lại mỗi vòng.
- Ánh sáng tự viết trong onBeforeCompile (không dùng hệ bóng của three) để 12 uniform điều khiển được mà không biên dịch lại.
- Bóng: một shadow map trực giao 120 m, PCSS tự viết. Mặt trời nâng 18°, hướng trước-trái.
- Temporal upscaling vẽ ở 67% (điện thoại 60%), tự giảm tới 45% khi fps thấp.
- Người đi bộ đứng/ngồi yên. Xe giao thông đi theo làn, không có giao lộ, đèn đỏ.
- Phản chiếu phẳng chỉ ở Cửa Lò sau mưa và sông Lam.

## Kiểm tra đã làm
- Chụp bằng Chrome headless với SwiftShader (không có GPU). Lỗi console: 0.
- fps ở đó khoảng 0,5–2 khi bật hết: KHÔNG đại diện cho máy có GPU. Mục tiêu 60/30 fps CHƯA được xác nhận.
- Draw call: tối đa khoảng 215. Tam giác: 1,4–1,8 triệu mỗi khung (tính mọi lượt vẽ) – có thể nặng với điện thoại yếu.
- Âm thanh chưa được nghe thử.

## Việc làm tiếp để giống thật hơn
1. Dùng ảnh thật (npm run assets) và ảnh chụp mặt tiền cho nhà ống.
2. Người và xe máy còn kiểu khối; thay bằng mô hình .glb, thêm chuyển động.
3. Tán cây nhìn gần còn lộ thẻ lá; thêm nhiều loại lá và LOD.
4. Thân taxi cần thêm chi tiết (đường gân, đèn thật, nội thất qua kính).
5. Biển, núi, cao ốc ở xa còn đơn giản.


## Model checklist (bản chỉnh sửa)

| Model | Hình học đã dùng | Tình trạng / phần còn tròn |
|---|---|---|
| Taxi người chơi | Loft mặt cắt, Box, Beam, Torus, Cylinder; thêm gân dập hông, panel capo/cốp, viền đèn, gương cánh, tay nắm lồi, 5 chấu | Thân không dùng Sphere/Capsule. Bánh, lốp, đèn tròn và một số chi tiết gương vẫn tròn có chủ đích. Hốc bánh đang được tạo bằng profile nâng gầm theo cung, chưa phải Boolean khoét xuyên thân. |
| Ô tô giao thông | Dùng chung loft và trim của taxi | Có gân và chi tiết đèn; lazăng đơn giản hơn xe người chơi. |
| Nhà ống | Box và các thanh Box; mái hiên dạng tấm nghiêng | Cạnh chính sắc. Cửa sổ, cột và một số phụ kiện hình trụ vẫn tròn. Mỗi căn có biến thể màu/tầng/mặt tiền. Chưa có mô hình mái tôn sóng chi tiết đồng nhất trên mọi nhà. |
| Xe máy | Torus, Box, Cylinder, Beam | Yếm và thân vẫn thiên về khối đơn giản; bánh tròn là đúng hình dạng. Người lái còn hình học khối, chưa có rig khớp xương/animation. |
| Người | Cylinder, Box, Beam, một số Sphere | Đầu vẫn tròn; tay/chân là đoạn khối cứng, chưa có dáng đi hoạt họa. |
| Phi lao | Cylinder/đoạn thân, cành Beam, cụm lá kim instanced | Thân/cành đã có độ khúc; lá là cụm thẻ kim, chưa phải lá kim 3D riêng lẻ. |

## Chu trình ngày đêm

| Giờ game | Màu trời | Nắng mục tiêu | Trạng thái đèn |
|---|---|---|---|
| 06:00 | Bình minh hồng cam, chân trời sáng | Thấp, ấm | Đèn đường tắt dần |
| 12:00 | Xanh nhạt, sáng | Trắng ấm, mạnh | Đèn đường tắt |
| 17:30 | Vàng cam chiều | Vàng ấm, thấp dần | Đèn đường chuẩn bị bật |
| 21:00 | Xanh đen, có sao | Xanh lạnh, yếu | Cần bật đèn đường, cửa sổ và neon |

Điều khiển thời gian: mặc định 17:00; giữ nút **Giờ** để tua; nhấn **G** để chuyển qua 06:00 / 12:00 / 17:30 / 21:00.

## Hạng mục mới trong bản chỉnh sửa

- Thêm chi tiết gân dập, viền đèn, gương cánh, tay nắm và panel capo/cốp cho taxi.
- Bổ sung lát granite, bậc, bồn hoa, lan can, cột cờ, ghế, thùng rác và khối công trình bao quanh khu quảng trường hiện có trong cảnh Vinh.
- Thêm hai cụm tín hiệu giao thông theo mỗi đoạn cảnh, chu kỳ xanh 25 giây / vàng 3 giây / đỏ 22 giây và bảng đếm ngược.
- Thêm đồng hồ game, nút giữ tua giờ và phím G.

**Giới hạn cần nói rõ:** phiên bản này chưa hoàn tất toàn bộ đặc tả: tín hiệu chưa điều khiển trạng thái phanh đồng bộ cho mọi xe AI tại mọi giao lộ; HUD cảnh báo vượt đèn đỏ chưa phát còi theo sự kiện; đèn đường, đèn pha, cửa sổ/neon, phản chiếu và volumetric chưa được nối hoàn chỉnh theo giờ. Quảng trường là cảnh dựng theo yêu cầu đặt trong cảnh Vinh; tên gọi và vị trí “Quảng trường Bình Minh” ven sông Lam gần cầu Bến Thủy chưa được xác minh bằng nguồn địa lý, nên không khẳng định đây là địa danh thật. Chưa có số đo FPS ngày/đêm trên GPU thật nên không công bố số liệu giả.
