# Phase 10: Security, Testing & Deployment Guide (`GG Educore`)

## 1. Start PostgreSQL with Docker
```bash
cd integrated-lms
cp .env.example .env
docker compose up -d
```

## 2. Run Prisma Migrations & Seed
```bash
cd apps/backend-api
npm install
npx prisma migrate dev --schema=../../database/schema/schema.prisma --name init
npx tsx ../../database/seed/seed.ts
```

## 3. Start Backend & Portals
- **Backend API**: `npm --workspace=apps/backend-api run dev` (`http://localhost:4000`)
- **Main Website**: `npm --workspace=apps/main-website run dev` (`http://localhost:3000`)
- **Student Portal**: `npx --workspace=apps/student-portal next dev -p 3001`
- **CRM Portal**: `npx --workspace=apps/crm-portal next dev -p 3002`
- **HRM Portal**: `npx --workspace=apps/hrm-portal next dev -p 3003`
- **Super Admin Portal**: `npx --workspace=apps/admin-portal next dev -p 3004`

## 4. Production Security Checklist
- [x] **Argon2id** password hashing (`auth.ts`, `payments.ts`, `hrm.ts`)
- [x] **HTTP-only, SameSite=Lax** session cookies + JWT access/refresh rotation
- [x] **RBAC** (`requireRole(...)`) enforced on every portal API route
- [x] **Razorpay** server-side HMAC-SHA256 signature & webhook verification with `idempotencyKey`
- [x] **Isolated Code Sandbox** (`CODE_SANDBOX_URL`) — untrusted code never runs on the main server
- [x] **Helmet**, **CORS** allowlist, **Rate Limiting**, and **AuditLog** persistence
- [ ] Enforce **HTTPS/TLS** via Nginx/Cloudflare/Cloud Run in production
