-- PostGIS holds lot shapes and roads for add-map. It must exist before any
-- table with a geometry column. The role that runs this needs the right to
-- create extensions.
CREATE EXTENSION IF NOT EXISTS postgis;
