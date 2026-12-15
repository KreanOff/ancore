#!/bin/sh
set -eu
: "${ANCORE_DB_PASSWORD:?Brak hasła aplikacji do bazy.}"
export ANCORE_DB_USER="${ANCORE_DB_USER:-ancore}"
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --port "${PGPORT:-5432}" --set=ON_ERROR_STOP=1 <<'SQL'
\getenv app_user ANCORE_DB_USER
\getenv app_database POSTGRES_DB
\getenv app_password ANCORE_DB_PASSWORD
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password';
ALTER DATABASE :"app_database" OWNER TO :"app_user";
GRANT USAGE, CREATE ON SCHEMA public TO :"app_user";
SQL
