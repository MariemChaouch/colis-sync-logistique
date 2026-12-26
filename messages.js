const router = require('express').Router();
const amqp = require('amqplib');
const pool = require('./db');

router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM journal_message WHERE $1 = '' OR statut = $1 ORDER BY id DESC LIMIT 50`,
      [req.query.statut || '']);
    res.json(rows);
  } catch (e) { res.status(500).json({ erreur: e.message }); }
});

// Rejouer un message rejeté, après correction éventuelle du JSON
router.post('/:id/rejouer', async (req, res) => {
  let conn;
  try {
    const { rows } = await pool.query(
      `SELECT routing_key FROM journal_message WHERE id = $1 AND sens = 'RECU' AND statut = 'DLQ'`,
      [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ erreur: 'Message non rejouable' });
    const texte = req.body.contenu;
    JSON.parse(texte);   // refuse un JSON illisible
    conn = await amqp.connect(process.env.RABBIT_URL || 'amqp://admin:admin@localhost:5672');
    const channel = await conn.createConfirmChannel();
    channel.publish('colis.exchange', rows[0].routing_key, Buffer.from(texte),
      { persistent: true, contentType: 'application/json' });
    await channel.waitForConfirms();
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ erreur: e.message });
  } finally {
    await conn?.close();
  }
});

module.exports = router;