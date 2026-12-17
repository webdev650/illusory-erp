# Illusory ERP — Technical Requirements Document (TRD)

## 1. Architecture
- **Frontend**: React + Vite + Tailwind CSS (hosted on Vercel: `illusory-erp.vercel.app`), route-level `React.lazy` code splitting.
- **Backend**: Node.js + Express + Mongoose (hosted on Render: `illusory-erp.onrender.com`), API format `{ success, data, message }`, Zod validation.
- **Database**: MongoDB Atlas (`illusory-erp` database, 101 Mongoose models, least-privilege `readWrite` user enforced in `db.js`).
- **File Storage**: Cloudinary (private/signed URLs, 5 MB limit, magic-byte validation).

## 2. Security & Compliance
- **Auth**: HttpOnly, Secure, SameSite JWT cookies + refresh token rotation (`Session`), 5-attempt 15-min lockout, `AuthEvent` (365-day TTL).
- **Authorization**: `requireAuth` + `requirePermission` + `visibility.service.js` + `AccessGrant` per-request evaluation.
- **Encryption**: bcrypt passwords, SHA-256 refresh/reset tokens, AES-256-GCM field-level encryption for `SafetyInfo`.
- **Headers & Rate Limits**: `helmet`, `trust proxy`, HTTPS redirect, strict CORS, `X-Robots-Tag: noindex`, `robots.txt` (`Disallow: /`), 429 rate limiters.

## 3. Timezone & Money
- All timestamps stored in **UTC** in MongoDB and displayed in **`Asia/Kolkata` (IST)**.
- All monetary values stored as **integer paise**.
