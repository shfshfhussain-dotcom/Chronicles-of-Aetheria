# Security Specification — Chronicles of Aetheria Cloud Save & Account Auth

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Game State)**:
   - `/users/{userId}` stores Google account metadata (`uid`, `displayName`, `email`, `photoURL`, timestamps). Only the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may read, create, or update their document. Listing `/users` is strictly denied (`allow list: if false`).
2. **Relational Parent Integrity (Anti-Orphan Invariant)**:
   - `/users/{userId}/profile/{profileId}` and `/users/{userId}/saves/{slotId}` require `exists(/databases/$(database)/documents/users/$(userId))` on creation, and enforce `ownerId == request.auth.uid`.
3. **Immutable Identity & Server Timestamps**:
   - `uid`, `ownerId`, `slotId`, and `createdAt` cannot be modified after creation (`incoming().createdAt == existing().createdAt`).
   - All `createdAt` and `updatedAt` fields must equal `request.time`.
4. **Strict Key & Type Boundaries**:
   - Every document enforces `hasAll` + `hasOnly` to block shadow fields (`isAdmin`, `role`, `verified`, etc.), bounded strings (`<= 120`–`512`), bounded numeric ranges (`level` 1–350, `hairStyle` 0–3, `faceStyle` 0–2), and bounded arrays (`inventory <= 200`, `exploredChunks <= 650`, `openedFeatures <= 500`).
5. **Query Security Enforcement**:
   - `allow list` on `/users/{userId}/saves/{slotId}` explicitly requires `isSignedIn() && isOwner(userId) && resource.data.ownerId == request.auth.uid`.

## 2. "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/abc/saves/autosave` when `request.auth == null`.
2. **Cross-User Read/Write**: Signed in as `uid_A`, attempting `get`/`create`/`update` on `/users/uid_B/saves/autosave`.
3. **Unverified Email Write**: Signed in with `request.auth.token.email_verified == false`, attempting to create `/users/uid_A`.
4. **Shadow Field Injection (Privilege Escalation)**: Creating `/users/uid_A` with extra key `isAdmin: true` or `role: "admin"`.
5. **OwnerId Spoofing**: Creating `/users/uid_A/saves/slot_1` with `ownerId: "uid_B"`.
6. **Immutable `createdAt` Tampering**: Updating `/users/uid_A/saves/autosave` while modifying `createdAt`.
7. **Client-Forged `updatedAt`**: Submitting `updatedAt` different from `request.time`.
8. **Out-of-Bounds Level Injection**: Setting `level: 9999` or `level: 0` (outside `1..350`) in `CloudSaveSlot`.
9. **Path ID Poisoning**: Attempting to write `/users/uid_A/saves/../../other` or `/users/uid_A/saves/arbitrary_slot` outside `['autosave', 'slot_1', 'slot_2', 'slot_3']`.
10. **Denial-of-Wallet Oversized String**: Injecting a 50KB string into `customization.name` (`max 18`) or `label` (`max 120`).
11. **Denial-of-Wallet Unbounded Array**: Submitting `inventory` with 500 entries (`max 200`) or `exploredChunks` with 2,000 entries (`max 650`).
12. **Blanket Directory Enumeration**: Running `list` on `/users` to scrape player emails (`allow list: if false`).
