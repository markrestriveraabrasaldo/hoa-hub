-- Runs once, as the all-powerful user, when the local database is first created.

-- The user the app, the migrations and the tests connect as. It owns the
-- databases but is not a superuser, so row security applies to it. That is
-- what keeps one HOA's rows hidden from another (add-auth, design Decision 2).
CREATE ROLE hoa_hub LOGIN PASSWORD 'hoa_hub_local';

-- One database to work with, and one for tests so they never touch your data.
CREATE DATABASE hoa_hub OWNER hoa_hub;
CREATE DATABASE hoa_hub_test OWNER hoa_hub;

-- Only a superuser can install PostGIS, so it is installed here. The first
-- migration asks for it too, and finds it already there.
\connect hoa_hub
CREATE EXTENSION IF NOT EXISTS postgis;
\connect hoa_hub_test
CREATE EXTENSION IF NOT EXISTS postgis;
