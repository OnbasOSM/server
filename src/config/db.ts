import { Pool } from "pg";
import dotenv from 'dotenv';

dotenv.config();

export const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'rodalies_user',
  password: process.env.DB_PASSWORD || 'rodalies_password',
  database: process.env.DB_NAME || 'rodalies_db',
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
    console.error('Unexpected error in PostgreSQL: ', err)
});