# chatcam Security Specification

## 1. Data Invariants
- Every user's private PII (`email`), privacy preferences, and notification settings live strictly under `/users/{userId}/private/settings`, readable and writable only by `request.auth.uid == userId`.
- Public profiles (`/users/{userId}`) contain zero PII (`email`, `phone`, coordinates).
- Location records (`/users/{userId}/location/current`) default to `sharing: false` (Ghost Mode). Friends can read a location document only if `sharing == true` AND the viewer exists in `/users/{userId}/friends/{viewerId}`.
- Every chat thread and message is inaccessible unless `request.auth.uid` is present in the parent chat document's bounded `participantIds` list.
- Friend requests can only be read or updated by `fromUid` or `toUid`, and terminal statuses (`accepted`, `rejected`) cannot be mutated back to `pending`.
- Stories enforce `expiresAt` within 24–25 hours of server `request.time`.
- Every create/update validates strict key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string `.size()` bounds, ID regexes, and `request.time` server timestamps.
- Saved Memories and Blocked Users are strictly owner-scoped.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Identity Spoofing on Story**: Create `/stories/s1` with `authorId: "someone_else"` -> `PERMISSION_DENIED`.
2. **PII Snooping**: User B attempts `get` on `/users/userA/private/settings` -> `PERMISSION_DENIED`.
3. **Ghost Mode Breach**: Non-friend or friend reads `/users/userA/location/current` while `sharing: false` -> `PERMISSION_DENIED`.
4. **Private Chat Eavesdropping**: User C (not in `participantIds`) attempts `get`/`list` on `/chats/c1/messages` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Update `/users/userA` with extra `{ isAdmin: true }` -> `PERMISSION_DENIED`.
6. **Value Poisoning**: Create `/spotlight/p1` with `title` of 500 characters -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/users/bad$id!with*symbols` -> `PERMISSION_DENIED`.
8. **Fake Timestamp**: Create `/stories/s2` with backdated client `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Terminal State Reversal**: Update `/friendRequests/r1` from `accepted` back to `pending` -> `PERMISSION_DENIED`.
10. **Blanket Collection Scrape**: Unauthenticated or scoped query trying to list all `/reports` or `/friendRequests` -> `PERMISSION_DENIED`.
11. **Memory Cross-Read**: User B reads `/users/userA/memories/m1` -> `PERMISSION_DENIED`.
12. **Message Delete Impersonation**: User B marks User A's message as `deleted: true` -> `PERMISSION_DENIED`.
