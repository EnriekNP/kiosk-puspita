<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/a651bb28-364e-4255-b0e2-9474baa93099

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env` and set secure values, especially:
   - `SESSION_SECRET`
   - `BOOTSTRAP_ADMIN_USERNAME`
   - `BOOTSTRAP_ADMIN_PASSWORD`
3. Run the app:
   `npm run dev`

## Docker Deployment

1. Copy `.env.example` to `.env` and set secure values.
2. Build and run container:
   `docker compose up -d --build`
3. Open app:
   `http://localhost:3000`

Data persistence:
- SQLite DB is stored in `./data` (mounted to `/app/data`)
- Uploaded files are stored in `./uploads` (mounted to `/app/uploads`)

## E2E Test

Run automated API/security E2E:

`npm run test:e2e`

Manual UI checklist:

`tests/e2e/UI_CHECKLIST.md`
