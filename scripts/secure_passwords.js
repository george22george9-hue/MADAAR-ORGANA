const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  if (!process.env.DATABASE_URL || !process.env.ADMIN_PASSWORD) throw new Error('DATABASE_URL and ADMIN_PASSWORD are required');
  console.log('Hashing admin password with bcrypt...');
  const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
  
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, 'usr-admin']);
  console.log('Admin password securely hashed in Neon database!');

  // Test verify
  const user = (await pool.query('SELECT password_hash FROM users WHERE id = $1', ['usr-admin'])).rows[0];
  const isMatch = await bcrypt.compare(process.env.ADMIN_PASSWORD, user.password_hash);
  console.log('Verification test result:', isMatch);

  await pool.end();
}

main().catch(console.error);
