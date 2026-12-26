const amqp = require('amqplib');
const pool = require('./db');

// Applique un message du mobile dans la base, à l'intérieur de la transaction
async function appliquer(db, msg) {
  const d = msg.data;
  if (msg.entity !== 'colis') throw new Error('Entite inconnue : ' + msg.entity);

  if (msg.action === 'UPDATE') {
    await db.query(
      `UPDATE colis SET statut = $1, motif_echec = $2, remarque_client = $3,
              updated_at = now(), last_source = 'MOBILE'
       WHERE colis_uuid = $4`,
      [d.statut, d.motifEchec ?? null, d.remarqueClient ?? null, d.colisUuid]);
  } else if (msg.action === 'CREATE') {
    // La logistique range le colis dans la tournée du livreur à cette date (créée si besoin)
    let tourneeId = null;
    const livreur = await db.query('SELECT 1 FROM livreur WHERE id = $1', [d.livreurId ?? null]);
    if (livreur.rowCount > 0) {
      let t = await db.query('SELECT id FROM tournee WHERE livreur_id = $1 AND date_tournee = $2',
        [d.livreurId, d.dateMission]);
      if (t.rowCount === 0) {
        t = await db.query('INSERT INTO tournee (date_tournee, livreur_id) VALUES ($1, $2) RETURNING id',
          [d.dateMission, d.livreurId]);
      }
      tourneeId = t.rows[0].id;
    }
    await db.query(
      `INSERT INTO colis (colis_uuid, reference, destinataire_nom, destinataire_tel,
                          adresse_livraison, tournee_id, statut, last_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'MOBILE')
       ON CONFLICT (colis_uuid) DO UPDATE SET
         reference = EXCLUDED.reference, destinataire_nom = EXCLUDED.destinataire_nom,
         destinataire_tel = EXCLUDED.destinataire_tel, adresse_livraison = EXCLUDED.adresse_livraison,
         tournee_id = EXCLUDED.tournee_id, updated_at = now(), last_source = 'MOBILE'`,
      [d.colisUuid, d.reference, d.destinataireNom, d.destinataireTel,
       d.adresseLivraison, tourneeId, d.statut || 'EN_COURS']);
  } else if (msg.action === 'DELETE') {
    await db.query('DELETE FROM colis WHERE colis_uuid = $1', [d.colisUuid]);
  } else {
    throw new Error('Action inconnue : ' + msg.action);
  }
}

async function journaliser(msg, routingKey, statut) {
  try {
    await pool.query(
      `INSERT INTO journal_message (message_id, sens, action, routing_key, statut, contenu)
       VALUES ($1, 'RECU', $2, $3, $4, $5)`,
      [msg?.messageId ?? null, msg?.action ?? null, routingKey, statut, msg ? JSON.stringify(msg) : null]);
  } catch (e) {
    console.error('Journal impossible :', e.message);
  }
}

async function startConsumer() {
  const conn = await amqp.connect(process.env.RABBIT_URL || 'amqp://admin:admin@localhost:5672');
  const channel = await conn.createChannel();
  await channel.prefetch(1);

  await channel.consume('colis.vers.logistique', async (raw) => {
    if (!raw) return;
    const cle = raw.fields.routingKey;
    let msg;
    const rejeter = async (raison) => {
      console.error('Message rejete (DLQ) :', raison);
      await journaliser(msg, cle, 'DLQ');
      channel.nack(raw, false, false);
    };

    try { msg = JSON.parse(raw.content.toString()); }
    catch { return rejeter('JSON illisible'); }

    if (!msg?.messageId || !msg.action || !msg.entity || !msg.data?.colisUuid) {
      return rejeter('champ obligatoire manquant');
    }
    if (msg.source === 'LOGISTIQUE') return channel.ack(raw);   // anti-boucle

    let db;
    try {
      db = await pool.connect();
      await db.query('BEGIN');
      // Idempotence : un messageId déjà vu est ignoré
      const nouveau = await db.query(
        'INSERT INTO message_traite (message_id) VALUES ($1) ON CONFLICT DO NOTHING', [msg.messageId]);
      if (nouveau.rowCount === 0) {
        await db.query('ROLLBACK');
        console.log('Doublon ignore');
        return channel.ack(raw);
      }
      await appliquer(db, msg);
      await db.query('COMMIT');
      channel.ack(raw);
      await journaliser(msg, cle, 'OK');
      console.log('Message recu et applique :', cle);
    } catch (e) {
      if (db) await db.query('ROLLBACK').catch(() => {});
      await rejeter(e.message);
    } finally {
      db?.release();
    }
  });
  console.log('En attente des messages du mobile');
}

module.exports = { startConsumer };