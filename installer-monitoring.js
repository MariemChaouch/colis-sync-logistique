const fs = require('fs');
const pool = require('./db');

function modifier(fichier, avant, apres, repere) {
  const texte = fs.readFileSync(fichier, 'utf8');
  if (texte.includes(repere)) return console.log('deja fait :', fichier);
  if (!avant.test(texte)) return console.log('NON TROUVE :', fichier);
  fs.writeFileSync(fichier, texte.replace(avant, apres));
  console.log('modifie :', fichier);
}

// Garder le JSON de chaque message dans le journal
modifier('rabbit.js', /routing_key, statut\)(\s+)VALUES \(\$1, 'ENVOYE', \$2, \$3, \$4\)`, \[messageId, action, routingKey, statut\]/,
  (m, e) => "routing_key, statut, contenu)" + e + "VALUES ($1, 'ENVOYE', $2, $3, $4, $5)`, [messageId, action, routingKey, statut, JSON.stringify(message)]",
  'contenu');
modifier('consumer.js', /routing_key, statut\)(\s+)VALUES \(\$1, 'RECU', \$2, \$3, \$4\)`,(\s+)\[msg\?\.messageId \?\? null, msg\?\.action \?\? null, routingKey, statut\]/,
  (m, e, f) => "routing_key, statut, contenu)" + e + "VALUES ($1, 'RECU', $2, $3, $4, $5)`," + f + "[msg?.messageId ?? null, msg?.action ?? null, routingKey, statut, msg ? JSON.stringify(msg) : null]",
  'contenu');
modifier('server.js', /app\.use\(express\.static\('public'\)\);/,
  (m) => m + "\napp.use('/api/messages', require('./messages'));", '/api/messages');
modifier('db/schema.sql', /  statut VARCHAR\(10\),(\s+)cree_le/,
  (m, e) => "  statut VARCHAR(10)," + e + "contenu TEXT," + e + "cree_le", 'contenu TEXT');

pool.query('ALTER TABLE journal_message ADD COLUMN IF NOT EXISTS contenu TEXT')
  .then(() => console.log('base a jour'))
  .catch((e) => console.error(e.message))
  .finally(() => pool.end());