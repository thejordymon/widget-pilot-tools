---
name: Shared Supabase safety
description: Database environment boundary confirmed by the user.
---

The preview and the live site use the same Supabase database.

**Why:** The user confirmed that both use the same database when asked before upload-transaction work.

**How to apply:** Treat writes from preview as live-data changes. Run synthetic upload and destructive failure tests only against an isolated disposable database. Confirm the target and authorization before applying Supabase migrations.
