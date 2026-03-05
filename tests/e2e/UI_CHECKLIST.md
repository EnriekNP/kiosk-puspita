# UI Checklist (Manual)

Gunakan checklist ini setelah `npm run test:e2e` selesai, untuk melengkapi evidence UI sesuai plan.

## Prasyarat

- Server running (`npm run dev`)
- Admin credentials valid
- Minimal 1 user role `user`

## Halaman Yang Wajib Dibuka

- `/admin/login`
- `/admin`
- `/admin/employees`
- `/admin/ratings`
- `/admin/settings`
- `/`
- `/rate`
- `/feedback`
- `/thank-you`

## Suite B - Admin UI Functional

1. Login page (`/admin/login`)
- Input salah -> error message muncul
- Input benar -> redirect ke `/admin`

2. Dashboard (`/admin`)
- Kartu stats tampil
- Sorting tabel performa bisa berubah naik/turun

3. Employees (`/admin/employees`)
- List tampil
- Tambah karyawan berhasil
- Edit karyawan berhasil
- Toggle aktif/nonaktif berhasil
- Delete karyawan berhasil
- Generate token berhasil

4. Upload image (di modal employee)
- Upload file gambar valid -> sukses
- Upload file non-image -> gagal

5. Ratings (`/admin/ratings`)
- List tampil
- Filter employee/date bekerja
- Export CSV bisa diunduh

6. Settings (`/admin/settings`)
- Update settings berhasil
- Add user baru berhasil
- Change password butuh current password
- Wrong current password ditolak

## Suite C - Kiosk UI Functional

1. Scan/validate token valid dari `/`
- Token valid lanjut ke flow rating

2. Token invalid/expired/used
- Masing-masing menampilkan pesan error sesuai

3. Flow rating rendah
- Rating rendah mengarah ke `/feedback`
- Submit lalu lanjut `/thank-you`

## Evidence Yang Harus Dikumpulkan

- Screenshot tiap halaman admin
- Screenshot tiap status penting kiosk (valid, invalid, expired, used)
- Copy ringkas request/response penting dari `test-results/e2e-report-*.md`
- Catat defect severity:
  - P0: auth bypass / data breach
  - P1: fungsi inti gagal
  - P2: non-blocking
