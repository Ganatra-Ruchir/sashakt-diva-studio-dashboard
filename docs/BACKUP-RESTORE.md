# Backups and restore — Diva ERP

There are two layers of protection. Use both.

| Layer | What it covers | Where |
|---|---|---|
| **Neon point-in-time restore (PITR)** | Undo a bad change from minutes or days ago. | Neon console → project → Branches → Restore. The window depends on the Neon plan (check it; the free plan is short). |
| **Nightly encrypted dump** | A copy outside Neon, for an account problem, accidental project deletion, or a restore window that has passed. | GitHub Actions → "Nightly database backup" → artifacts (kept 35 days). |

## One-time setup

1. **Create a read-only database role in Neon** (SQL editor, as the owner):
   ```sql
   CREATE ROLE diva_backup LOGIN PASSWORD '<long random password>';
   GRANT pg_read_all_data TO diva_backup;
   ```
2. Copy the **direct** (not `-pooler`) connection string for `diva_backup` and add `?sslmode=require`.
3. In GitHub, open the repository → Settings → Secrets and variables → Actions and add:
   - `BACKUP_DATABASE_URL`: the connection string from step 2.
   - `BACKUP_PASSPHRASE`: a random passphrase of at least 24 characters. **Store a copy in the organisation's password manager and on paper in a safe place.** Without it, no backup can be opened.
4. Actions → "Nightly database backup" → **Run workflow** once, and check that it goes green. The log shows row counts from a test restore.

GitHub pauses scheduled workflows in repositories with no activity for 60 days. If the nightly run stops appearing, open Actions and re-enable it.

If the repository is public, anyone can download the artifacts. They are AES-256 encrypted, but consider making the repository private.

## Restoring from a nightly backup

You need PostgreSQL 17 client tools (`pg_restore`, `psql`) and `gpg`.

1. Download the artifact from the workflow run and unzip it.
2. Check and decrypt it:
   ```bash
   sha256sum -c diva-YYYYMMDDTHHMMZ.sha256
   gpg --decrypt --output diva.dump diva-YYYYMMDDTHHMMZ.dump.gpg   # asks for BACKUP_PASSPHRASE
   ```
3. **Restore into a new Neon branch or database first, never straight over production:**
   ```bash
   pg_restore --no-owner --no-privileges -d "<connection string of the NEW database>" diva.dump
   ```
4. Check the counts (users, beneficiaries, assignments, income) against `counts.txt` from the same artifact, and open the app against the new database on a Vercel preview deployment.
5. When you are satisfied, point production at it (change `DATABASE_URL` in Vercel), or copy back only the rows you need.
6. Delete the decrypted `diva.dump` file when you are done.

## Practice

Do a practice restore into a scratch Neon branch **once a quarter**, and write down how long it took. A backup that has never been restored is not yet a backup.
