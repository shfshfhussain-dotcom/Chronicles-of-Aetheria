# Security Specification — Chronicles of Aetheria Cloud Save & Account Auth

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Game State)**:
   - `/users/{userId}` stores Google account metadata (`uid`, `displayName`, `email`, `photoURL`, timestamps). Only the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or verified super-admin may read; only verified owner may create/update.
2. **Relational Parent Integrity & Immutable Owner**:
   - `/users/{userId}/profile/{profileId}` (`hero` and `vault`), `/users/{userId}/saves/{slotId}`, and `/users/{userId}/adminGrants/active` enforce `ownerId == request.auth.uid` on owner writes.
3. **Immutable Identity & Server Timestamps**:
   - `uid`, `ownerId`, `slotId`, and `createdAt` cannot be modified after creation (`incoming().createdAt == existing().createdAt`).
   - All `createdAt` and `updatedAt` fields must equal `request.time`.
4. **Strict Key & Type Boundaries**:
   - Every document enforces `hasAll` + `hasOnly` to block shadow fields, bounded strings (`<= 120`–`512`), bounded numeric ranges (`level` 1–800, `skillPoints` 0–50000, `attributes` 1–9999, `hairStyle` 0–3, `faceStyle` 0–2), and bounded arrays (`inventory <= 200`, `ownedItemIds <= 300`, `ownedMounts <= 60`, `ownedCompanions <= 30`, `unlockedAbilities <= 64`, `unlockedSkills <= 60`, `exploredChunks <= 650`, `openedFeatures <= 500`).
5. **Forever Account Vault (`/users/{userId}/profile/vault`) & Admin Grants (`/users/{userId}/adminGrants/active`)**:
   - Stores permanent account-wide progression across all slots and new adventures: unlocked races, active race, owned weapons/gear IDs, owned horses/mounts, owned companions, Grimoire skills/progress, highest level, gold, attributes, skill points, defeated bosses, and unlocked worlds (`mortal`, `inferno`, `abyss`, `celestial`, `chaos`, `heaven`).
   - Super-admin grants may optionally assign `assignedRace` (`null` or `'human' | 'rabbit' | 'devil' | 'shark'`) which is validated strictly in `isValidAdminGrants`.
6. **Query Security Enforcement**:
   - `allow list` on `/users/{userId}/saves/{slotId}` explicitly requires `isSignedIn() && isOwner(userId) && resource.data.ownerId == request.auth.uid`.

## 2. "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/abc/saves/autosave` or `/users/abc/profile/vault` when `request.auth == null`.
2. **Cross-User Read/Write**: Signed in as `uid_A`, attempting `get`/`create`/`update` on `/users/uid_B/saves/autosave` or `/users/uid_B/profile/vault`.
3. **Unverified Email Write**: Signed in with `request.auth.token.email_verified == false`, attempting to create `/users/uid_A`.
4. **Shadow Field Injection (Privilege Escalation)**: Creating `/users/uid_A` or `vault` with extra key `isAdmin: true` or `role: "admin"`.
5. **OwnerId Spoofing**: Creating `/users/uid_A/saves/slot_1` or `/users/uid_A/profile/vault` with `ownerId: "uid_B"`.
6. **Immutable `createdAt` Tampering**: Updating `/users/uid_A/saves/autosave` or `vault` while modifying `createdAt`.
7. **Client-Forged `updatedAt`**: Submitting `updatedAt` different from `request.time`.
8. **Out-of-Bounds Level Injection**: Setting `level: 9999` or `level: 0` (outside `1..800`) in `CloudSaveSlot` or `AccountVault`.
9. **Path ID Poisoning**: Attempting to write `/users/uid_A/saves/arbitrary_slot` outside `['autosave', 'slot_1', 'slot_2', 'slot_3']` or `/users/uid_A/profile/other` outside `['hero', 'vault']`.
10. **Denial-of-Wallet Oversized String**: Injecting a 50KB string into `customization.name` (`max 18`) or `label` (`max 120`).
11. **Denial-of-Wallet Unbounded Array**: Submitting `inventory` > 200, `ownedMounts` > 60, `ownedItemIds` > 300, or `exploredChunks` > 650.
12. **Unauthorized Super-Admin Enumeration**: Non-admin user attempting `list` on `/users` (`allow list: if isAdmin()`).

