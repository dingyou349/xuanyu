# Cloud account database backups

The dedicated database is dumped into `/opt/horosa/backups` at 03:20 Shanghai time each day, with a random delay of up to ten minutes. The directory is root-only, and the backup retains the most recent seven successfully created archives. It stops before free disk space drops below 4 GiB or an individual dump exceeds 3 GiB. A successful scheduled run checks the archive catalog, but that alone does not prove restoration.

Inspect the timer and its last run with `systemctl status horosa-cloud-backup.timer` and `journalctl -u horosa-cloud-backup.service`. Run the deployed `backup.py verify` to restore the newest archive into a randomly named temporary database in the same PostgreSQL instance. The check covers the columns needed for sign-in, third-party identities, account merge, archive ownership, avatars, conversations, daily quota and authentication throttling. It also checks guest trial quota when the source database has that table. It removes the temporary database after verification. A pre-migration archive may require replaying migrations against the isolated restore before it can serve the current application.

The primary backup directory is root-only and holds unencrypted copies for local recovery. A separate encrypted copy can protect against host or disk loss.

## Encrypted copies

Install `age` on the backup host and generate a native X25519 key on the recovery host. Keep the decryption identity there. Place the corresponding public recipients in a root-owned file on the backup host, with one `age1…` key per line. The public file can have mode `0644`. Provision a dedicated offsite mount or a dedicated volume whose encrypted objects are copied offsite by the storage operator. The backup destination requires mode `0700` and root ownership. Configure the storage system's retention separately from the seven local dumps.

Set both paths in the root-owned `/opt/horosa/backup-encrypted.env` used by the systemd service.

~~~ini
HOROSA_BACKUP_ENCRYPTED_DIR=/mnt/horosa-backup/archives
HOROSA_BACKUP_AGE_RECIPIENTS=/opt/horosa/backup-recipients.txt
~~~

After a local dump passes the catalog check, the service encrypts it and publishes the `.dump.age` file atomically on the destination filesystem. An unavailable mount, invalid recipients or encryption failure makes the service fail while leaving the valid local dump available. Observe `horosa-cloud-backup.service` through the host's normal monitoring. A failed copy can be retried with `backup.py encrypt-latest` using the same two environment variables, once the destination has been recovered. The retry checks the local archive first and never overwrites a published copy.

On a recovery host, restore a trusted offsite copy into a fresh, isolated PostgreSQL database. Use the PostgreSQL client version matching the source and check both commands' exit status. For example, in Bash with `PGHOST` set to the isolated server's socket directory and `PGUSER` set to the recovery role:

~~~sh
set -o pipefail
age --decrypt --identity /secure/recovery-identity /recovery/horosa-backup.dump.age |
  pg_restore --single-transaction --no-owner --no-privileges --dbname=horosa_recovery_check
~~~

If either command fails, discard that recovery database. After success, verify the schema, account and identity links, archive ownership, and conversation ownership before promoting a recovery. Observe the expected backup age and service failures from the monitoring host. The public recipients, retention policy, offsite destination and alert receiver are deployment configuration.

## Recovery rehearsal

Use the PostgreSQL image pinned in `compose.yaml` and run the opt-in test from the repository, in a temporary container with no published ports. For a Linux shell:

~~~sh
pg_image=$(awk '/image: postgres(:[^ ]+)?@sha256:/ { print $2; exit }' deploy/cloud-account/compose.yaml)
docker run --rm --security-opt no-new-privileges \
  --tmpfs /tmp:size=1g,mode=1777 --tmpfs /run/horosa-backup-copy:size=32m,mode=0700 \
  -e HOROSA_TEST_BACKUP_RESTORE=1 \
  --mount "type=bind,source=$PWD/deploy/cloud-account/backup.py,target=/fixture/deploy/cloud-account/backup.py,readonly" \
  --mount "type=bind,source=$PWD/scripts/tests/test_cloud_backup.py,target=/fixture/scripts/tests/test_cloud_backup.py,readonly" \
  --mount "type=bind,source=$PWD/scripts/initialize-ai-postgres.sql,target=/fixture/scripts/initialize-ai-postgres.sql,readonly" \
  --mount "type=bind,source=$PWD/backend/cloud-node/migrations/archives,target=/fixture/backend/cloud-node/migrations/archives,readonly" \
  --mount "type=bind,source=$PWD/backend/cloud-node/migrations/auth,target=/fixture/backend/cloud-node/migrations/auth,readonly" \
  --entrypoint sh "$pg_image" -euc \
  'apk add --no-cache python3 age; python3 -B -m unittest discover -s /fixture/scripts/tests -p test_cloud_backup.py -v'
~~~

The fixture starts its own PostgreSQL cluster on a private Unix socket, applies the account migrations, generates a throwaway recovery key and uses synthetic records. It checks encryption, corrupt-copy rejection, restoration and the outcome when the copy filesystem is absent.

## Same-major PostgreSQL update rehearsal

Pull the pinned image in `compose.yaml` and the image used by the existing cluster before running this check. Pass the previous image by digest. For the 16.15 to 16.16 update the command is:

~~~sh
HOROSA_TEST_POSTGRES_UPGRADE_FROM=postgres@sha256:aa6cb33cf4c19c765cefcf48d96176258800870a9a1e930ad126200f9d825139 \
  python3 -B -m unittest scripts.tests.test_cloud_backup.PostgresUpgradeTest
~~~

The rehearsal opens a temporary data volume with the previous image and then the candidate. It compares synthetic account, OAuth, archive, conversation and quota records after the update, and again after restoring the earlier dump. It also exercises the isolated restore used for production backups and verifies that it preserves the source database locale. Finally it reopens the data volume on the previous image to verify a same-major rollback.

### Verify a production backup with the candidate image

Run as root on the backup host. Use the image pinned by digest in `compose.yaml` and pull it to that host before verification. Run the deployed script or the exact reviewed candidate script.

~~~sh
pg_image=$(awk '/image: postgres(:[^ ]+)?@sha256:/ { print $2; exit }' compose.yaml)
python3 -B /opt/horosa/backup.py verify-image "$pg_image"
~~~

The command opens the newest root-only backup on the host, reads the live database version and settings through a local Docker socket, and restores the archive into the candidate with the source encoding and collation. The candidate has a read-only root filesystem, no network or published port, bounded CPU and memory, and temporary in-memory storage on a host with swap disabled. The backup is streamed directly into `pg_restore`. Success requires the expected columns and enabled account-merge guards, followed by removal of the candidate container. The container has a separate 35-minute limit so it can stop and be removed if the verification client exits unexpectedly. The command returns a single JSON record with the archive timestamp, size, SHA-256, versions, locale and check counts. Keep that record with the release evidence.

Check that the archive is within the required backup age and was taken after any schema migration. If the existing archive predates the deployed schema, run `python3 -B /opt/horosa/backup.py create --keep-existing` and verify the new archive. This can add one preflight archive without removing existing copies. The normal scheduled run resumes the seven-archive retention. Active data-volume promotion, offsite recovery and post-update public account checks each require their own evidence. Review the applicable index maintenance in the [PostgreSQL 16.16 release notes](https://www.postgresql.org/docs/16/release-16-16.html) before changing the production image.

### Switch the production database image

Use an agreed maintenance window. Check the latest restore evidence and hold the backup lock during the switch so a scheduled job cannot start a dump while the service stops. Record the live cluster identifier, data mount, listen address, image and relevant database index checks. Confirm the previous and candidate images are both present by digest. Save a protected copy of the active Compose configuration. Use its project name and complete set of configuration files to compare the resolved service definitions before applying any change. The database image is the only intended configuration delta.

Recreate only the database service. For the current single-file database configuration, run this on the deployment host after validating the updated file.

~~~sh
docker compose -p horosa-cloud -f /opt/horosa/compose.yaml up -d --no-deps --pull never \
  --force-recreate --timeout 35 --wait --wait-timeout 45 database
~~~

Verify the running version, cluster identifier, data mount, TCP listener, database schema and enabled merge guards. Verify the account service and the database-backed management health endpoint locally, then run the public API boundary checks from a normal HTTPS environment. Compare the container IDs and process start times of the other services to record any restart or recovery. Leave the verified dump and the previous image available for recovery.

If database health, cluster identity, or the required schema checks fail, use the previous digest and the same verified data mount for the immediate same-major rollback. Restore only the image setting if other deployment configuration has changed since the saved copy. Repeat the local and public probes after rollback. If the data directory itself is suspect, stop the switch and rehearse recovery into a separate database before promoting a recovered copy. Reopening a previous minor image was verified with the synthetic data volume. See [Docker Compose options](https://docs.docker.com/reference/cli/docker/compose/up/) and the [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/).
