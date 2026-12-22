-- Mot de passe de test des deux livreurs : test1234
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO entrepot (nom, adresse, ville) VALUES ('Entrepot central', 'Zone industrielle', 'Grombalia');

INSERT INTO livreur (id, nom, telephone, login, mot_de_passe_hash) VALUES
(1, 'Ahmed Trabelsi', '+216 20 111 222', 'ahmed', crypt('test1234', gen_salt('bf', 10))),
(2, 'Youssef Ben Ali', '+216 50 123 456', 'youssef', crypt('test1234', gen_salt('bf', 10)));
SELECT setval('livreur_id_seq', 2);

INSERT INTO tournee (date_tournee, entrepot_id, livreur_id) VALUES
(CURRENT_DATE, 1, 1),
(CURRENT_DATE, 1, 2);

INSERT INTO colis (colis_uuid, reference, destinataire_nom, destinataire_tel, adresse_livraison, poids_kg, tournee_id, last_source) VALUES
('0d9f5e3c-7a21-4c58-8b47-2f1a6e9c4d10', 'COL-2026-1045', 'Sami Ben Ali', '+216 20 000 000', '12 rue de la Republique, Grombalia', 2.50, 1, 'LOGISTIQUE'),
('9a3b7c52-1d64-48e0-b2f9-5e8d0c6a1b37', 'COL-2026-1046', 'Leila Mansour', '+216 22 333 444', '5 avenue Habib Bourguiba, Nabeul', 1.20, 2, 'LOGISTIQUE');
