// Contrôles de saisie, exécutés avant les routes de l'API
const pool = require('./db');

const aujourdhui = () => new Date().toLocaleDateString('en-CA');   // AAAA-MM-JJ
const TEL = /^(\+216)?\d{8}$/;

async function dateTournee(id) {
  const { rows } = await pool.query(
    `SELECT to_char(date_tournee, 'YYYY-MM-DD') AS d FROM tournee WHERE id = $1`, [id]);
  return rows[0]?.d;
}

async function controler(req) {
  const [, ressource, id] = req.path.split('/');
  const creation = req.method === 'POST';
  const b = req.body || {};
  for (const k of Object.keys(b)) if (typeof b[k] === 'string') b[k] = b[k].trim();
  // un champ est contrôlé s'il est obligatoire (création) ou envoyé (modification)
  const envoye = (k) => creation || b[k] !== undefined;
  const tel = (k) => {
    if (b[k] && !TEL.test(b[k].replace(/\s/g, ''))) return 'Téléphone : 8 chiffres, avec ou sans +216';
  };

  if (ressource === 'colis') {
    if (creation) {
      b.reference = (b.reference || '').toUpperCase();
      if (!/^COL-\d{4}-\d{4}$/.test(b.reference)) return 'Référence : format COL-2026-0001';
      const r = await pool.query('SELECT 1 FROM colis WHERE upper(reference) = $1', [b.reference]);
      if (r.rowCount) return 'Cette référence existe déjà';
    }
    if (envoye('destinataire_nom') && !/^\p{L}[\p{L} '-]{1,99}$/u.test(b.destinataire_nom || '')) {
      return 'Destinataire : au moins 2 lettres, sans chiffres';
    }
    if (envoye('adresse_livraison') && (b.adresse_livraison || '').length < 3) return 'Adresse obligatoire';
    if (tel('destinataire_tel')) return tel('destinataire_tel');
    if (b.tournee_id) {
      const actuel = creation ? null
        : (await pool.query('SELECT tournee_id FROM colis WHERE id = $1', [id])).rows[0];
      if (String(actuel?.tournee_id) !== String(b.tournee_id)) {
        const d = await dateTournee(b.tournee_id);
        if (!d) return 'Tournée introuvable';
        if (d < aujourdhui()) return 'Impossible : cette tournée est déjà passée';
        const actif = await pool.query(
          'SELECT 1 FROM tournee t JOIN livreur l ON l.id = t.livreur_id WHERE t.id = $1 AND l.actif',
          [b.tournee_id]);
        if (!actif.rowCount) return 'Impossible : ce livreur est désactivé';
      }
    }
  }

  if (ressource === 'tournees') {
    if (b.date_tournee) {
      const ancienne = creation ? null : await dateTournee(id);
      if (b.date_tournee !== ancienne && b.date_tournee < aujourdhui()) return 'La date ne peut pas être passée';
    }
    if (b.livreur_id) {
      const r = await pool.query('SELECT 1 FROM livreur WHERE id = $1 AND actif', [b.livreur_id]);
      if (!r.rowCount) return 'Livreur inconnu ou désactivé';
    }
  }

  if (ressource === 'livreurs') {
    if (envoye('nom') && !/^\p{L}[\p{L} '-]{2,99}$/u.test(b.nom || '')) return 'Nom : au moins 3 lettres';
    if (envoye('login')) {
      if (!/^[a-z0-9._-]{3,50}$/i.test(b.login || '')) return 'Identifiant : au moins 3 caractères, sans espace';
      const r = await pool.query('SELECT 1 FROM livreur WHERE login = $1 AND id <> $2', [b.login, id || 0]);
      if (r.rowCount) return 'Cet identifiant existe déjà';
    }
    if ((creation || b.mot_de_passe) && (b.mot_de_passe || '').length < 8) return 'Mot de passe : 8 caractères minimum';
    if (tel('telephone')) return tel('telephone');
  }
}

module.exports = async (req, res, next) => {
  if (!['POST', 'PUT'].includes(req.method) || req.path.startsWith('/messages')) return next();
  try {
    const erreur = await controler(req);
    if (erreur) return res.status(400).json({ erreur });
    next();
  } catch (e) { res.status(400).json({ erreur: 'Valeur non valide' }); }
};