#!/bin/sh
# Runs every migration plus the guard tests on a throwaway local Postgres database.
set -e
cd "$(dirname "$0")/.."
DB=build_room_test
su postgres -c "psql -q -c 'drop database if exists $DB' -c 'create database $DB'"
PSQL="su postgres -c"
run() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB -f $(pwd)/$1" ; }
run tests/auth_stub.sql
for f in supabase/migrations/*.sql; do run "$f"; done
run tests/guard_test.sql
