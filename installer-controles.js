const fs = require('fs');

function modifier(fichier, avant, apres, repere) {
  const texte = fs.readFileSync(fichier, 'utf8');
  if (texte.includes(repere)) return console.log('deja fait :', fichier);
  if (!texte.includes(avant)) return console.log('NON TROUVE :', fichier);
  fs.writeFileSync(fichier, texte.replace(avant, () => apres));
  console.log('modifie :', fichier);
}

modifier('server.js', 'app.use(express.json());',
  "app.use(express.json());\napp.use('/api', require('./validation'));", './validation');

// Le rafraîchissement automatique ne doit plus effacer le message d'erreur
modifier('public/index.html', "document.getElementById('erreur').textContent = r.ok ? '' : data.erreur;",
  "if (method !== 'GET' || !r.ok) document.getElementById('erreur').textContent = r.ok ? '' : data.erreur;",
  "method !== 'GET'");

// Le calendrier ne propose plus les dates passées
modifier('public/tournees.html', 'chargerLivreurs();',
  "form.date_tournee.min = new Date().toLocaleDateString('en-CA');\n    chargerLivreurs();", '.min =');