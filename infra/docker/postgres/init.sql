CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Ensure the devpulse database exists with proper encoding
ALTER DATABASE devpulse SET timezone TO 'UTC';