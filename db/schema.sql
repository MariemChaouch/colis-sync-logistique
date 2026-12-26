DROP TABLE IF EXISTS journal_message, message_traite, bordereau, colis, tournee, livreur, entrepot CASCADE;

CREATE TABLE entrepot (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  adresse VARCHAR(255),
  ville VARCHAR(80)
);

CREATE TABLE livreur (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  telephone VARCHAR(20),
  login VARCHAR(50) UNIQUE NOT NULL,
  mot_de_passe_hash VARCHAR(100) NOT NULL,
  actif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE tournee (
  id SERIAL PRIMARY KEY,
  date_tournee DATE NOT NULL,
  entrepot_id INT REFERENCES entrepot(id),
  livreur_id INT REFERENCES livreur(id),
  statut VARCHAR(20) DEFAULT 'PLANIFIEE'
);

CREATE TABLE colis (
  id SERIAL PRIMARY KEY,
  colis_uuid UUID UNIQUE NOT NULL,
  reference VARCHAR(30) UNIQUE NOT NULL,
  destinataire_nom VARCHAR(100),
  destinataire_tel VARCHAR(20),
  adresse_livraison VARCHAR(255),
  poids_kg NUMERIC(6,2),
  statut VARCHAR(20) DEFAULT 'EN_COURS' CHECK (statut IN ('EN_COURS','LIVRE','ECHEC')),
  motif_echec VARCHAR(255),
  remarque_client VARCHAR(255),
  tournee_id INT REFERENCES tournee(id),
  updated_at TIMESTAMPTZ DEFAULT now(),
  last_source VARCHAR(10)
);

CREATE TABLE bordereau (
  id SERIAL PRIMARY KEY,
  tournee_id INT REFERENCES tournee(id),
  date_edition TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE message_traite (
  message_id UUID PRIMARY KEY,
  traite_le TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE journal_message (
  id SERIAL PRIMARY KEY,
  message_id UUID,
  sens VARCHAR(10),
  action VARCHAR(10),
  routing_key VARCHAR(60),
  statut VARCHAR(10),
  contenu TEXT,
  cree_le TIMESTAMPTZ DEFAULT now()
);
