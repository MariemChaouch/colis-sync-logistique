const router = require('express').Router();
const pool = require('./db');
const { publier } = require('./rabbit');

router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT t.id, to_char(t.date_tournee, 'YYYY-MM-DD') AS date_tournee,
              t.livreur_id, l.nom AS livreur_nom, COUNT(c.id)::int AS nb_colis
       FROM tournee t
       JOIN livreur l ON l.id = t.livreur_id
       LEFT JOIN colis c ON c.tournee_id = t.id
       GROUP BY t.id, l.nom
       ORDER BY t.date_tournee DESC, t.id`);
    res.json(rows);
  } catch (e) { res.status(500).json({ erreur: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { date_tournee, livreur_id } = req.body || {};
    if (!date_tournee || !livreur_id) {
      return res.status(400).json({ erreur: 'date et livreur sont obligatoires' });
    }
    const { rows } = await pool.query(
      `INSERT INTO tournee (date_tournee, entrepot_id, livreur_id)
       VALUES ($1, 1, $2) RETURNING id`, [date_tournee, livreur_id]);
    res.status(201).json(rows[0]);
  } catch (e) { res.status(400).json({ erreur: e.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const { date_tournee, livreur_id } = req.body || {};
    const { rows } = await pool.query(
      `UPDATE tournee SET date_tournee = COALESCE($1, date_tournee),
              livreur_id = COALESCE($2, livreur_id)
       WHERE id = $3
       RETURNING to_char(date_tournee, 'YYYY-MM-DD') AS date, livreur_id`,
      [date_tournee || null, livreur_id || null, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ erreur: 'Tournée introuvable' });

    // Les colis de la tournée changent de date ou de livreur : le mobile doit le savoir
    const colis = await pool.query('SELECT colis_uuid FROM colis WHERE tournee_id = $1', [req.params.id]);
    for (const c of colis.rows) {
      await publier('UPDATE', {
        colisUuid: c.colis_uuid, dateMission: rows[0].date, livreurId: rows[0].livreur_id
      });
    }
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ erreur: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    const nb = await pool.query('SELECT 1 FROM colis WHERE tournee_id = $1', [req.params.id]);
    if (nb.rowCount > 0) {
      return res.status(400).json({ erreur: 'Cette tournée contient des colis, elle ne peut pas être supprimée' });
    }
    await pool.query('DELETE FROM bordereau WHERE tournee_id = $1', [req.params.id]);
    await pool.query('DELETE FROM tournee WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ erreur: e.message }); }
});

router.get('/:id/bordereau', async (req, res) => {
  try {
    const colis = await pool.query(
      `SELECT reference, destinataire_nom, destinataire_tel, adresse_livraison, poids_kg
       FROM colis WHERE tournee_id = $1 ORDER BY reference`, [req.params.id]);
    await pool.query('INSERT INTO bordereau (tournee_id) VALUES ($1)', [req.params.id]);
    res.json(colis.rows);
  } catch (e) { res.status(400).json({ erreur: e.message }); }
});

module.exports = router;