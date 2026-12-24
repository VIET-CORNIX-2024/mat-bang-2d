# Vẽ Mặt Bằng 2D — Phong Thủy & Nội Thất (Web / PWA)

Ứng dụng vẽ mặt bằng 2D kéo thả chạy trực tiếp trên trình duyệt máy tính và cài đặt được như app trên điện thoại (iOS / Android).

## Tính năng chính
- Vẽ tường, phòng 4 cạnh, đo khoảng cách bằng **popup nhập số chính xác** (dễ dùng trên cả desktop & mobile).
- Hỗ trợ chuyển đổi đơn vị **`mm` / `cm` / `m`** tức thì.
- Quét vùng chọn nhiều đối tượng, **Nhóm / Bỏ nhóm (`Ctrl+G` / `Ctrl+Shift+G`)**, copy/dán (`Ctrl+C`/`Ctrl+V`), nhân đôi (`Ctrl+D`).
- Kéo thả, **phóng to/thu nhỏ (Scale 4 góc)** và **xoay góc tự do** trực tiếp bằng cảm ứng / chuột.
- **La Kinh 24 sơn hướng** & **Cửu Cung Phi Tinh (Huyền Không Phi Tinh)** tự khớp khung nhà, hỗ trợ nhiều bản sao.
- Thư viện nội thất 2D sinh động & nhóm đồ thờ phong thủy.
- Lưu tự động trên trình duyệt, xuất/nhập JSON, xuất ảnh PNG, chèn ảnh nền đồ nét.
- Hỗ trợ cài đặt thành ứng dụng **PWA** trên điện thoại và dùng offline.

## Chạy ở máy cá nhân
```bash
npm install
npm run dev
```

## Deploy miễn phí
Repo đã cấu hình sẵn GitHub Actions (`.github/workflows/deploy.yml`).
Chỉ cần vào **Settings → Pages → Source: GitHub Actions** là trang web sẽ tự động build và phát hành tại:
`https://viet-cornix-2024.github.io/mat-bang-2d/`
