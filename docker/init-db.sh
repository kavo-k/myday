#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=app_password="$APP_DB_PASSWORD" <<'SQL'
CREATE ROLE myday_app LOGIN PASSWORD :'app_password';
CREATE DATABASE myday OWNER myday_app;
CREATE DATABASE myday_test OWNER myday_app;
SQL
