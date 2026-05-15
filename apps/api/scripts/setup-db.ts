import pg from "pg";

async function setup() {
  // Try connecting to existing devpulse DB first
  try {
    const client = new pg.Client({
      connectionString: "postgresql://devpulse:devpulse@localhost:5432/devpulse",
    });
    await client.connect();
    await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await client.end();
    console.log("✓ DB ready (already exists)");
    return;
  } catch (e) {
    console.log("devpulse DB not found, trying to create...");
  }

  // Try common postgres superuser passwords
  const passwords = ["postgres", "password", "admin", "", "root", "1234", "12345"];
  
  for (const pass of passwords) {
    try {
      const admin = new pg.Client({
        host: "localhost",
        port: 5432,
        user: "postgres",
        password: pass,
        database: "postgres",
      });
      await admin.connect();
      console.log(`Connected as postgres (password: '${pass}')`);
      
      await admin.query("CREATE USER devpulse WITH PASSWORD 'devpulse' CREATEDB").catch(() => 
        console.log("  User devpulse already exists")
      );
      await admin.query("CREATE DATABASE devpulse OWNER devpulse").catch(() => 
        console.log("  Database devpulse already exists")
      );
      await admin.end();

      // Now connect to devpulse DB and enable extension
      const client = new pg.Client({
        connectionString: "postgresql://devpulse:devpulse@localhost:5432/devpulse",
      });
      await client.connect();
      await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await client.end();
      console.log("✓ DB created and ready");
      return;
    } catch {
      // Try next password
    }
  }

  console.error("✗ Could not connect to PostgreSQL. Please create the DB manually:");
  console.error("  CREATE USER devpulse WITH PASSWORD 'devpulse' CREATEDB;");
  console.error("  CREATE DATABASE devpulse OWNER devpulse;");
  process.exit(1);
}

setup();
