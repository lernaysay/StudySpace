# StudySpace — Supabase integration
1. Run database-upgrade.sql in the existing Supabase SQL Editor.
2. Open this folder in VS Code and run index.html using Live Server (not file://).
3. Register a new Supabase account, confirm email if required, then sign in. Configure Authentication URL settings for your local and deployed site as needed.
4. Test adding/deleting subjects, saving/deleting sessions, settings, logout and reload. Test with two accounts to verify isolation.
Old local accounts and records are not automatically migrated. Keep the old browser data and original ZIP; do not clear storage. Existing local passwords were stored in plaintext; use a new password for Supabase. Tasks table is reserved for future UI. Custom wallpaper and sidebar preferences remain local. Internet is required for Supabase and CDN. No live database/browser tests were performed.

Password recovery: In Supabase Authentication > URL Configuration, add the exact Live Server page URL with ?reset=1 to Redirect URLs (for example http://127.0.0.1:5500/index.html?reset=1). Add the equivalent deployed URL when hosting. Test Forgot password, email link, new password, and sign-in. No additional SQL needed.

Calendar planner: run calendar-upgrade.sql in Supabase SQL Editor before testing tasks. Existing subject exam dates appear automatically.
