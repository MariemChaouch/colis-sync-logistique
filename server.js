const { randomUUID } = require('crypto');
const express = require('express');
const pool = require('./db');
const { initRabbit, publier } = require('./rabbit');
const { startConsumer } = require('./consumer');

const app = express();
app.use(express.json());
app.use('/api', require('./validation'));
app.use(express.static('public'));
app.use('/api/messages', require('./messages'));
app.use('/api/livreurs', require('./livreurs'));
app.use('/api/tournees', require('./tournees'));

function erreur(res, e, code = 400) {
  console.error(e);
  res.status(code).json({ erreur: e.message });
}

// Un colis avec sa date et son livreur, sous les noms du contrat
async function lireColis(id) {
  const { rows } = await pool.query(
    `SELECT c.colis_uuid AS "colisUuid", c.reference,
            c.destinataire_nom AS "destinataireNom", c.destinataire_tel AS "destinataireTel",
            c.adresse_livraison AS "adresseLivraison",
            to_char(t.date_tournee, 'YYYY-MM-DD') AS "dateMission",
            t.livreur_id AS "livreurId", c.statut
     FROM colis c LEFT JOIN tournee t ON t.id = c.tournee_id
     WHERE c.id = $1`, [id]);
  return rows[0];
}

app.get('/api/colis', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*, to_char(t.date_tournee, 'YYYY-MM-DD') AS date_mission,
              t.livreur_id, l.nom AS livreur_nom
       FROM colis c
       LEFT JOIN tournee t ON t.id = c.tournee_id
       LEFT JOIN livreur l ON l.id = t.livreur_id
       ORDER BY c.id`);
    res.json(rows);
  } catch (e) { erreur(res, e, 500); }
});

app.get('/api/tournees', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT t.id, to_char(t.date_tournee, 'YYYY-MM-DD') AS date_tournee, l.nom AS livreur_nom
       FROM tournee t JOIN livreur l ON l.id = t.livreur_id
       ORDER BY t.date_tournee DESC, t.id`);
    res.json(rows);
  } catch (e) { erreur(res, e, 500); }
});

app.post('/api/colis', async (req, res) => {
  try {
    const { reference, destinataire_nom, destinataire_tel, adresse_livraison, poids_kg, tournee_id } = req.body || {};
    if (!reference || !tournee_id) {
      return res.status(400).json({ erreur: 'reference et tournee_id sont obligatoires' });
    }
    const { rows } = await pool.query(
      `INSERT INTO colis (colis_uuid, reference, destinataire_nom, destinataire_tel,
                          adresse_livraison, poids_kg, tournee_id, last_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'LOGISTIQUE') RETURNING *`,
      [randomUUID(), reference, destinataire_nom, destinataire_tel, adresse_livraison, poids_kg, tournee_id]);
    await publier('CREATE', await lireColis(rows[0].id));
    res.status(201).json(rows[0]);
  } catch (e) { erreur(res, e); }
});

app.put('/api/colis/:id', async (req, res) => {
  try {
    const { destinataire_nom, destinataire_tel, adresse_livraison, poids_kg, tournee_id } = req.body || {};
    const avant = await lireColis(req.params.id);
    const { rows } = await pool.query(
      `UPDATE colis SET
         destinataire_nom  = COALESCE($1, destinataire_nom),
         destinataire_tel  = COALESCE($2, destinataire_tel),
         adresse_livraison = COALESCE($3, adresse_livraison),
         poids_kg          = COALESCE($4, poids_kg),
         tournee_id        = COALESCE($5, tournee_id),
         updated_at = now(), last_source = 'LOGISTIQUE'
       WHERE id = $6 RETURNING *`,
      [destinataire_nom, destinataire_tel, adresse_livraison, poids_kg, tournee_id, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ erreur: 'Colis introuvable' });

    // Le contrat demande d'envoyer seulement les champs modifiés
    const apres = await lireColis(req.params.id);
    const changes = {};
    for (const champ of ['destinataireNom', 'destinataireTel', 'adresseLivraison', 'dateMission', 'livreurId']) {
      if (avant[champ] !== apres[champ]) changes[champ] = apres[champ];
    }
    if (Object.keys(changes).length > 0) {
      await publier('UPDATE', { colisUuid: apres.colisUuid, ...changes });
    }
    res.json(rows[0]);
  } catch (e) { erreur(res, e); }
});

app.delete('/api/colis/:id', async (req, res) => {
  try {
    const { rows } = await pool.query('DELETE FROM colis WHERE id = $1 RETURNING colis_uuid', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ erreur: 'Colis introuvable' });
    await publier('DELETE', { colisUuid: rows[0].colis_uuid });
    res.status(204).end();
  } catch (e) { erreur(res, e); }
});

const PORT = process.env.PORT || 3000;
initRabbit()
  .then(startConsumer)
  .then(() => app.listen(PORT, () => console.log(`API Logistique sur http://localhost:${PORT}`)))
  .catch((e) => {
    console.error('Connexion RabbitMQ impossible :', e.message);
    process.exit(1);
  });