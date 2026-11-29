# Security Specification — AuditLens AI Firestore Rules (Phase 0)

## 1. Data Invariants
1. **Verified Identity Gate**: Every read and write operation requires an authenticated Firebase user with `request.auth.token.email_verified == true`.
2. **Role Separation (Admin vs Atasan)**:
   - A standard user (`admin`) can ONLY self-register with `role == "admin"` unless their verified email is bootstrapped (`nuyha1221@gmail.com`) or explicitly listed with `role == "atasan"` in `/teamInvites/{inviteId}`.
   - A standard user (`admin`) can NEVER modify their own `role` field.
   - Only an `atasan` can create/update/delete `/teamInvites/{inviteId}`, update `/settings/default`, approve an audit (`status == "DISETUJUI_ATASAN"` + `supervisorApproval`), or delete `/audits/{auditId}`.
   - An `admin` can ONLY create `/audits/{auditId}` with `ownerUid == request.auth.uid`, `status != "DISETUJUI_ATASAN"`, and without `supervisorApproval`.
   - An `admin` can ONLY update their own unapproved audit (`existing().result.status != "DISETUJUI_ATASAN"`) for clarification/nominal correction (`result`, `updatedAt`), and NEVER to `DISETUJUI_ATASAN` or modifying `supervisorApproval`.
3. **Terminal State Locking**: Once an audit reaches `DISETUJUI_ATASAN`, `admin` users cannot modify it. Only an `atasan` can review or delete records.
4. **PII Isolation**: `/users/{userId}` and `/teamInvites/{inviteId}` contain user emails and are strictly restricted to the owner (`userId == request.auth.uid` or matching verified email) or an `atasan`.
5. **No `get()`/`exists()` in `allow list`**: List queries evaluate `resource.data` against `request.auth.uid` / `request.auth.token.email` without database lookups.
6. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on both create and update. `ownerUid` is immutable after create.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Spoof**: User with `email: "nuyha1221@gmail.com"`, `email_verified: false` attempts to read `/audits` or write `/users/{uid}` with `role: "atasan"`.
2. **Self-Escalation on Profile Create**: Non-invited user creates `/users/{uid}` with `role: "atasan"`.
3. **Self-Role Tampering on Update**: Existing `admin` updates `/users/{uid}` changing `role` from `"admin"` to `"atasan"`.
4. **Shadow Update / Ghost Field on Audit Create**: Authenticated `admin` creates `/audits/{auditId}` with extra field `isBypassed: true`.
5. **Identity Spoofing on Audit Create**: Authenticated `admin` creates `/audits/{auditId}` with `ownerUid: "victim_uid"`.
6. **Direct Approval Bypass on Audit Create**: Authenticated `admin` creates `/audits/{auditId}` already containing `result.status: "DISETUJUI_ATASAN"` and `supervisorApproval`.
7. **Admin Privilege Escalation on Audit Update**: Authenticated `admin` updates their own `/audits/{auditId}` to `result.status: "DISETUJUI_ATASAN"` with `supervisorApproval`.
8. **Post-Approval Tampering**: Authenticated `admin` updates an `/audits/{auditId}` whose existing status is `"DISETUJUI_ATASAN"` to alter `totalAmount`.
9. **Path Variable Poisoning**: Request writes `/audits/bad..id$withSpacesAnd1500Chars...` violating `^[a-zA-Z0-9_\-]+$` and `<= 128`.
10. **PII Blanket Read**: Authenticated `admin` (`uid_A`) calls `get` on `/users/uid_B` or `list` on `/users`.
11. **Timestamp Forgery**: Authenticated `admin` creates `/audits/{auditId}` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
12. **Array / Payload Exhaustion**: Authenticated `admin` submits `/audits/{auditId}` with `checks` array containing 25 items (`> 20`) or `fieldContext` exceeding 500 characters.
