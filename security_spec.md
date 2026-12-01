# OnceChat Security Specification (Phase 0)

## 1. Data Invariants

1. **PII Isolation**: User email addresses live exclusively in `/users/{userId}`, readable and writable only by `request.auth.uid == userId`. Public profiles (`/publicProfiles/{userId}`) and lookup keys (`/usernames/{username}`) contain zero email/PII fields.
2. **Identity Integrity**: Every created `Snap`, `Story`, `Memory`, and `FriendLink` MUST bind its `senderId` / `authorId` / `ownerId` strictly to `request.auth.uid`.
3. **Referential Existence**: Creating a `Snap` requires `exists(/databases/$(database)/documents/publicProfiles/$(incoming().recipientId))`. Adding a `FriendLink` requires `exists(/databases/$(database)/documents/publicProfiles/$(friendId))`.
4. **Immutable Authorship & Timestamps**: `senderId`, `recipientId`, `authorId`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt`/`openedAt` MUST equal `request.time`.
5. **Ephemeral State Machine**: Photo snaps start in `status == 'sent'`, can only transition to `status == 'opened'` by `recipientId`, and are terminal once `'opened'` (cannot revert to `'sent'`).
6. **Strict Payload Boundaries**: Every string is bounded (`mediaData <= 500000`, `caption <= 300`, `username` matches `^[a-z0-9_]+$`), and shadow/ghost keys are blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update.
7. **No Unscoped List Queries**: Every `allow list` rule validates `resource.data` against `request.auth.uid` or `resource.data.visibility == 'public'`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Snap Create**: `{ senderId: "victim_uid", ... }` by attacker -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on PublicProfile**: `{ uid, username, displayName, avatarColor, snapScore: 0, updatedAt, isAdmin: true }` -> `PERMISSION_DENIED`.
3. **PII Read Leak**: Authenticated user A reads `/users/user_B` -> `PERMISSION_DENIED`.
4. **Username Hijack**: User A overwrites `/usernames/bob` where `existing().uid == 'bob_uid'` -> `PERMISSION_DENIED`.
5. **Orphaned Snap Recipient**: Snap sent to `recipientId: "non_existent_uid"` -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: Snap created with backdated `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED`.
7. **State Reversal Attack**: Recipient updates opened photo snap back from `status: 'opened'` to `status: 'sent'` -> `PERMISSION_DENIED`.
8. **Sender Marking Own Photo Snap Opened**: Sender updates `status: 'opened'` on snap meant for another recipient -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: Creating snap at `/snaps/invalid$id*with#chars` -> `PERMISSION_DENIED`.
10. **Denial of Wallet 1MB String**: Creating story with `caption` of 50,000 characters -> `PERMISSION_DENIED`.
11. **Blanket User List Scrape**: Listing `/users` or `/publicProfiles` without owner filter -> `PERMISSION_DENIED`.
12. **Unverified Email Write**: Write attempt with `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
