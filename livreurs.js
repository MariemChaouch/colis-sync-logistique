const router = require('express').Router();
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { publier } = require('./rabbit');

const COLONNES = 'id, nom, telephone, login, actif';   // jamais le hash vers la page

// Envoie le compte au mobile, avec les noms du contrat
function envoyer(action, l) {
  return publier(action, {
    livreurId: l.id, login: l.login, motDePasseHash: l.mot_de_passe_hash,
    nom: l.nom, telephone: l.telephone, actif: l.actif
  }, 'livreur');
}

router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${COLONNES} FROM livreur ORDER BY id`);
    res.json(rows);
  } catch (e) { res.status(500).json({ erreur: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { nom, telephone, login, mot_de_passe } = req.body || {};
    if (!nom || !login || !mot_de_passe) {
      return res.status(400).json({ erreur: 'nom, login et mot de passe sont obligatoires' });
    }
    const hash = await bcrypt.hash(mot_de_passe, 10);
    const { rows } = await pool.query(
      `INSERT INTO livreur (nom, telephone, login, mot_de_passe_hash)
       VALUES ($1, $2, $3, $4) RETURNING *`, [nom, telephone, login, hash]);
    await envoyer('CREATE', rows[0]);
    res.status(201).json({ id: rows[0].id });
  } catch (e) { res.status(400).json({ erreur: e.message }); }
});

// Modification et activation/désactivation (pas de suppression de compte)
router.put('/:id', async (req, res) => {
  try {
    const { nom, telephone, login, mot_de_passe, actif } = req.body || {};
    const hash = mot_de_passe ? await bcrypt.hash(mot_de_passe, 10) : null;
    const { rows } = await pool.query(
      `UPDATE livreur SET
         nom = COALESCE(NULLIF($1, ''), nom),
         telephone = COALESCE($2, telephone),
         login = COALESCE(NULLIF($3, ''), login),
         mot_de_passe_hash = COALESCE($4, mot_de_passe_hash),
         actif = COALESCE($5, actif)
       WHERE id = $6 RETURNING *`, [nom, telephone, login, hash, actif, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ erreur: 'Livreur introuvable' });
    await envoyer('UPDATE', rows[0]);
    res.json({ id: rows[0].id });
  } catch (e) { res.status(400).json({ erreur: e.message }); }
});

module.exports = router;