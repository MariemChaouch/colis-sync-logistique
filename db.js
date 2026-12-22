require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

// Connexion à PostgreSQL, avec les valeurs du fichier .env
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

module.exports = pool;