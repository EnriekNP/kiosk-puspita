# E2E Test Suite

Suite ini mengimplementasikan test plan Full E2E (Admin + Kiosk + API Security) dalam bentuk:

- Otomatis: API/security/regression checks
- Manual: UI checklist untuk halaman admin dan kiosk

## Jalankan

```bash
npm run test:e2e
```

Output report akan dibuat di folder `test-results/`:

- `e2e-report-<timestamp>.json`
- `e2e-report-<timestamp>.md`

## Konfigurasi Opsional

Environment variable yang bisa dioverride:

- `E2E_PORT` (default `3300`)
- `TEST_ADMIN_USERNAME` (default `admin`)
- `TEST_ADMIN_PASSWORD` (default `admin12345!`)
- `TEST_USER_USERNAME` (default `staff_user`)
- `TEST_USER_PASSWORD` (default `staffpass123!`)

## Cakupan Otomatis

- Suite A: Auth/Authz (401, 403, token invalid, expiry)
- Suite D: Contract & validation (required fields, malformed JSON, duplicate token)
- Suite B (backend-facing): employee CRUD, settings, password change, upload
- Suite C (API flow): validate token, submit rating, duplicate rating, low rating path
- Suite E: rate-limit login/API, upload URL protection

## Keterbatasan

- Redirect HTTPS (E4) ditandai `SKIP` karena butuh run khusus `NODE_ENV=production` + `ENFORCE_HTTPS=true` + reverse proxy context.
- UI interaction detail (sorting visual, redirect browser, export click behavior) diverifikasi lewat checklist manual di `tests/e2e/UI_CHECKLIST.md`.
