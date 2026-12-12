# Security Specification — Het Klassieke Cartoon Theater

## 1. Data Invariants
1. **Public Read-Only Catalog (Zero PII)**: `/cartoons/{cartoonId}` and `/catalog_meta/main` contain strictly public archival film metadata (`isPublic == true`) and zero user PII. Any visitor may read verified public catalog documents without logging in.
2. **Curator-Only Writes**: Only verified administrators (`request.auth.token.email_verified == true` matching the bootstrapped owner email or a trusted `/admins/{uid}` document) may create, update, or delete `/cartoons/{cartoonId}` or `/catalog_meta/main`.
3. **Immutable Creation Metadata**: On `/cartoons/{cartoonId}`, `id`, `addedAt`, and `createdAt` are immutable after creation; `createdAt` must equal `request.time` on create, and `updatedAt` must equal `request.time` on create and update.
4. **Strict Bounds & Schema Synchronicity**: Every string and array is strictly bounded (`id <= 128`, `title <= 240`, `normalizedTitle <= 220`, `description <= 500`, `thumbnailUrl <= 800`, `themes.size() <= 6`, `sources.size() <= 3`) and shadow keys are rejected via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.
5. **Protected Admin Registry**: `/admins/{adminId}` is strictly unreadable and unwritable by non-admins; self-assigned privilege escalation is impossible.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Cartoon Create**: Anonymous client attempts `setDoc(/cartoons/bugs-1, validCartoon)`.
2. **Non-Admin Authenticated Create**: Signed-in verified user who is not an admin attempts `setDoc(/cartoons/bugs-1, validCartoon)`.
3. **Spoofed Unverified Admin Email**: Auth token has `email: "petran.han@gmail.com"` but `email_verified: false`.
4. **Shadow / Ghost Field Injection on Create**: Admin attempts to create `/cartoons/bugs-1` with extra key `isAdminOverride: true`.
5. **Document ID Poisoning**: Admin attempts to create `/cartoons/bad$id/..` or a 200-char document ID failing `isValidId()`.
6. **ID Mismatch**: Admin attempts to create `/cartoons/bugs-1` where `data.id == "daffy-2"`.
7. **Invalid Studio Enum**: Admin attempts to write `studio: "dreamworks"` (outside `['warner', 'fleischer', 'disney']`).
8. **Unbounded Array Poisoning**: Admin attempts to write `sources` with 4 items or `themes` with 7 items.
9. **Client-Forged Server Timestamp**: Admin attempts to create `/cartoons/bugs-1` with a past/future `createdAt` not equal to `request.time`.
10. **Immutable Field Tampering on Update**: Admin attempts to alter `createdAt` or `addedAt` during an update on `/cartoons/bugs-1`.
11. **Non-Singleton Metadata Write**: Admin attempts to write `/catalog_meta/other` instead of `/catalog_meta/main`.
12. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc(/admins/{uid}, { role: "admin", createdAt: request.time })` or `getDoc(/admins/{otherUid})`.
