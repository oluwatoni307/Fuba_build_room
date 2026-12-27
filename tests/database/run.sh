#!/bin/sh
# Runs the data layer against a real PostgREST (the service Supabase uses) on a throwaway local database.
# Needs PostgreSQL and the PostgREST program. Set POSTGREST_BIN if it is not at /opt/pgrst/postgrest.
set -e
cd "$(dirname "$0")/../.."
BIN="${POSTGREST_BIN:-/opt/pgrst/postgrest}"
[ -x "$BIN" ] || { echo "PostgREST not found at $BIN. Set POSTGREST_BIN."; exit 1; }
DB=build_room_data_test
SECRET="local-test-secret-local-test-secret-123"
run() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $1 -f $(pwd)/$2"; }
su postgres -c "psql -q -c 'drop database if exists $DB' -c 'create database $DB'"
run $DB tests/auth_stub.sql
for f in supabase/migrations/*.sql; do run $DB "$f"; done
su postgres -c "psql -q -d $DB" <<SQL
do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator noinherit login password 'secret'; end if; end \$\$;
grant anon, authenticated to authenticator;
insert into auth.users values ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2'), ('00000000-0000-0000-0000-0000000000f3');
SQL
cat > /tmp/postgrest.conf <<CONF
db-uri = "postgres://authenticator:secret@127.0.0.1:5432/$DB"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$SECRET"
server-port = 3200
CONF
"$BIN" /tmp/postgrest.conf >/tmp/postgrest.log 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null' EXIT
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://127.0.0.1:3200/ && break; sleep 1; done
POSTGREST_URL=http://127.0.0.1:3200 JWT_SECRET="$SECRET" node --test --test-concurrency=1 tests/database/*.test.ts
