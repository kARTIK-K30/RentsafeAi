# RentSafe Security Specification (Phase 0)

## 1. Data Invariants
1. **User Profile Isolation**: Only the authenticated owner (`request.auth.uid == userId`) can read, create, or update `/users/{userId}`. Collection listing on `/users` is denied.
2. **Property Ownership**: Every property must have `userId == request.auth.uid`, valid 6-digit Indian PIN code, bounded strings, and immutable `createdAt`, `propertyId`, and `userId`.
3. **Inspection Integrity & Terminal Locking**: An inspection can only be created for an existing property owned by `request.auth.uid`. Draft inspections (`status == 'draft'`) can be updated; completed inspections (`status == 'completed'`) are locked against edits to preserve timestamped record integrity.
4. **Photo Evidence Relational Integrity**: A photo record can only be created if both the parent property and parent inspection exist and belong to `request.auth.uid`. Allowed MIME types are strictly `image/jpeg`, `image/png`, `image/webp` up to 10 MB.
5. **Report & Comparison Ownership**: Reports and comparison explanations require existing parent property and inspection ownership by `request.auth.uid`.
6. **Temporal Integrity**: `createdAt`, `updatedAt`, `uploadedAt`, and `generatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read/write to `/properties/{id}` -> `PERMISSION_DENIED`
2. Cross-user property read (`userB` reads `userA`'s property) -> `PERMISSION_DENIED`
3. Cross-user list query without `where('userId', '==', uid)` -> `PERMISSION_DENIED`
4. Identity spoofing on create (`userB` creates property with `userId: userA`) -> `PERMISSION_DENIED`
5. Shadow field injection (`isVerified: true` or `admin: true` on `users` or `properties`) -> `PERMISSION_DENIED`
6. Invalid document ID poisoning (1,500-char string or `/` in `{propertyId}`) -> `PERMISSION_DENIED`
7. Orphaned inspection creation referencing non-existent `propertyId` -> `PERMISSION_DENIED`
8. Cross-tenant inspection creation referencing `userA`'s `propertyId` as `userB` -> `PERMISSION_DENIED`
9. Terminal state bypass (updating checklist items after `status == 'completed'`) -> `PERMISSION_DENIED`
10. Client-forged `createdAt` or `uploadedAt` timestamp (not `request.time`) -> `PERMISSION_DENIED`
11. Unsupported photo MIME type (`application/javascript` or `image/svg+xml`) -> `PERMISSION_DENIED`
12. Value poisoning on update (100KB string in `propertyName` or mutating `userId`) -> `PERMISSION_DENIED`
