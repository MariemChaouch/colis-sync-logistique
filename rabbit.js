const amqp = require('amqplib');
const { randomUUID } = require('crypto');
const pool = require('./db');

let channel;

// Connexion et déclaration des files (mêmes paramètres que l'application Mobile)
async function initRabbit() {
  const conn = await amqp.connect(process.env.RABBIT_URL || 'amqp://admin:admin@localhost:5672');
  channel = await conn.createConfirmChannel();
  await channel.assertExchange('colis.exchange', 'topic', { durable: true });
  await channel.assertExchange('colis.dlx', 'direct', { durable: true });
  const files = {
    'colis.vers.mobile': ['colis.logistique.#', 'livreur.logistique.#'],
    'colis.vers.logistique': ['colis.mobile.#']
  };
  for (const [file, cles] of Object.entries(files)) {
    await channel.assertQueue(file + '.dlq', { durable: true });
    await channel.bindQueue(file + '.dlq', 'colis.dlx', file);
    await channel.assertQueue(file, {
      durable: true,
      arguments: { 'x-dead-letter-exchange': 'colis.dlx', 'x-dead-letter-routing-key': file }
    });
    for (const cle of cles) await channel.bindQueue(file, 'colis.exchange', cle);
  }
  console.log('RabbitMQ pret');
}

// Envoi d'un message au format du contrat (version 2)
async function publier(action, data, entity = 'colis') {
  const messageId = randomUUID();
  const routingKey = `${entity}.logistique.${action.toLowerCase()}`;
  const message = {
    messageId, source: 'LOGISTIQUE', action, entity,
    timestamp: new Date().toISOString(), version: 2, data
  };
  let statut = 'OK';
  try {
    await new Promise((resolve, reject) => {
      channel.publish('colis.exchange', routingKey, Buffer.from(JSON.stringify(message)),
        { persistent: true, contentType: 'application/json', messageId },
        (err) => (err ? reject(err) : resolve()));
    });
    console.log('Message envoye :', routingKey);
  } catch (e) {
    statut = 'ERREUR';
    console.error('Envoi impossible :', e.message);
  }
  try {
    await pool.query(
      `INSERT INTO journal_message (message_id, sens, action, routing_key, statut, contenu)
       VALUES ($1, 'ENVOYE', $2, $3, $4, $5)`, [messageId, action, routingKey, statut, JSON.stringify(message)]);
  } catch (e) {
    console.error('Journal impossible :', e.message);
  }
}

module.exports = { initRabbit, publier };