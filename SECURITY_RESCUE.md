# ORGANA security rescue — do not merge/deploy before these steps

This branch intentionally does **not** delete `data/organa.db`, `backups/`, or any
production data. `.gitignore` only prevents future accidental additions; already
tracked files remain tracked until a separate, reviewed history-cleanup step.

## Before merging

1. Make the GitHub repository private until secrets/data are cleaned from history.
2. Back up production outside Git:
   - Neon/Postgres: provider backup/snapshot plus a logical export (`pg_dump`) stored encrypted outside Git.
   - SQLite: copy `data/organa.db` plus `-wal`/`-shm` if present while the app is stopped, or use SQLite backup tooling.
   - Keep the existing JSON backup outside Git as a second copy.
   - Record file sizes/checksums and test restoring into a throwaway database. Do not test restore over production.
3. Rotate every credential that ever entered Git, even after this branch removes literals:
   - Neon/Postgres connection credentials.
   - Admin and any default/shared user passwords.
   - Supabase keys if exposed, VAPID private key if exposed, and any master key.
4. Set hosting environment variables (never commit values):
   - `DATABASE_URL`
   - `AUTH_SECRET` (at least 32 random characters; required in production for login sessions)
   - Supabase/VAPID variables only if those features are used.
5. Deploy this branch to a preview/staging environment first. Verify:
   - Login sets `organa_session` as HttpOnly; logout clears it.
   - Requests with forged identity headers/query values are rejected.
   - Servant/family-leader accounts cannot read another family's data.
   - Admin/priest/secretary flows still work.
   - Row counts for users, servants, members, meetings, attendance, tasks, and join requests match the pre-deploy backup.
6. Only after staging passes: merge, deploy, and repeat row-count checks.

## Separate history cleanup (later, reviewed)

Removing tracked database/backup files from the current tree is not enough; they
remain in Git history. Use a dedicated history-rewrite window after backups are
verified, force-push only with explicit approval, and have collaborators re-clone.
Do not do this as part of a normal merge.

## Known remaining work

- Full per-record church/family ownership checks in every service query.
- Rate limiting for login/change-password/join requests.
- Migrate any legacy plaintext passwords to bcrypt and force reset for shared/default accounts.
- Choose one production database path and retire parallel paths.
- Run lint/typecheck/build in CI and add integration tests with a disposable database.
