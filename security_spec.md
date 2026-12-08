# GrowVault Firestore Security Specification (Phase 0)

## 1. Data Invariants & Master Source of Truth
1. **Default Deny**: Any unmatched path under `/databases/{database}/documents` is denied for both read and write.
2. **Verified Identity**: All mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Bootstrap Owner & RBAC**: `raihanvgt@gmail.com` (with `email_verified == true`) is the bootstrapped owner. Additional admins/moderators are looked up strictly via `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` — never via untrusted client fields or custom claims.
4. **No Self-Assigned Roles**: On `players/{playerId}` create, non-admin callers may only create `role == 'player'` and `isBanned == false`. On update, `role` and `isBanned` cannot be modified by non-admin owners.
5. **PII Isolation**: Player `email` and `accountLocked` live exclusively in `/players/{playerId}/private/info`, never in `/players/{playerId}`. Readable/writable only by `isOwner(playerId)` or `isAdmin()`.
6. **Master Gate on Subcollections**: `/players/{playerId}/storage/{slotId}` checks `exists(/databases/$(database)/documents/players/$(playerId))`. `/worlds/{worldId}/access/{memberId}` fetches `/worlds/$(worldId)` and verifies `ownerId == request.auth.uid || isAdmin()`.
7. **Compact Native RLE Lists**: World tile arrays (`fgIds`, `fgLens`, `bgIds`, `bgLens`) are stored as native Firestore integer lists (never JSON strings) with equal parallel lengths and bounded `.size() <= 1800`.
8. **World Lock Protection**: Locked worlds (`isLocked == true`) may only be edited by `ownerId`, an explicit member in `/worlds/{worldId}/access/{uid}` with `canBuild == true`, or `isAdmin()`.
9. **Immutable Fields & Strict Server Timestamps**: `uid`, `ownerId`, `createdAt`, `name` (for worlds) are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on update.
10. **Append-Only Audit Logs**: `/auditLogs/{logId}` documents cannot be updated or deleted by regular users. Only admins can list all logs; players can only list their own (`resource.data.actorId == request.auth.uid`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Create**: Creating `/players/attacker` with `role: "owner"`. -> `PERMISSION_DENIED`
2. **Privilege Escalation on Update**: Updating own `/players/attacker` to set `role: "admin"` or `isBanned: false`. -> `PERMISSION_DENIED`
3. **Shadow Field Injection**: Updating `/players/user1` with extra ghost key `isVerified: true`. -> `PERMISSION_DENIED`
4. **Identity Spoofing**: Creating `/worlds/HACKED` with `ownerId: "victim_uid"`. -> `PERMISSION_DENIED`
5. **Locked World Vandalism**: Non-member updating `fgIds` on a locked world where `isLocked == true`. -> `PERMISSION_DENIED`
6. **Email Spoofing (Unverified)**: Request with `token.email == "raihanvgt@gmail.com"` and `email_verified == false`. -> `PERMISSION_DENIED`
7. **PII Leakage (Cross-User Read)**: User B attempting `get` on `/players/userA/private/info`. -> `PERMISSION_DENIED`
8. **Blanket Query Scraping**: Unscoped `list` on `/players` or `/worlds` including private worlds (`isPublic == false`). -> `PERMISSION_DENIED`
9. **ID Poisoning (Denial of Wallet)**: Creating a doc with a 500-char or regex-violating ID like `../evil$id`. -> `PERMISSION_DENIED`
10. **Array Overflow / Mismatched RLE**: Writing `backpackIds` with 65 items or `fgIds.size() != fgLens.size()`. -> `PERMISSION_DENIED`
11. **Timestamp Forgery**: Creating/updating a document with client-backdated `createdAt` or `updatedAt != request.time`. -> `PERMISSION_DENIED`
12. **Audit Log Tampering**: Regular player attempting `update` or `delete` on `/auditLogs/{logId}`. -> `PERMISSION_DENIED`
