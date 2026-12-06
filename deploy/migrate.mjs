import { readFile } from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';

export async function initializePostgres(sql) {
  const schema = await readFile(new URL('./postgres.sql', import.meta.url), 'utf8');
  // The checked-in schema contains only CREATE statements and its transaction wrapper.
  const statements = schema.split(';').map(statement => statement.trim()).filter(Boolean);
  if (statements.shift() !== 'BEGIN' || statements.pop() !== 'COMMIT'
      || !statements.length || statements.some(statement => !/^CREATE (TABLE|INDEX) IF NOT EXISTS\b/.test(statement))) {
    throw new Error('Expected a transaction containing additive schema statements.');
  }
  // Serialize setup when two deployments share a database.
  await sql.transaction([
    sql.query('SELECT pg_advisory_xact_lock(40821, 1)'),
    ...statements.map(statement => sql.query(statement)),
  ]);
}

if (import.meta.main) {
  const connection = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connection) {
    console.log('No Postgres connection configured. Database setup will run after Neon is connected.');
  } else {
    try {
      await initializePostgres(neon(connection));
      console.log('Photobooth Postgres tables are ready.');
    } catch (error) {
      const code = /^[A-Z0-9]{5}$/.test(error?.code) ? ' (Postgres ' + error.code + ')' : '';
      console.error('Photobooth database setup failed' + code + '. Check the Neon connection and schema permissions.');
      process.exitCode = 1;
    }
  }
}
