import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

try {
  const result = await pool.query(`
    SELECT
      current_database() AS database,
      current_user AS user,
      NOW() AS connected_at
  `);

  console.log('DATABASE CONNECTED SUCCESSFULLY');
  console.log(result.rows[0]);
} catch (error) {
  console.error('DATABASE CONNECTION FAILED:', error.message);
} finally {
  await pool.end();
}