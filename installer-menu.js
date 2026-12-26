const fs = require('fs');

for (const page of ['index', 'tournees', 'livreurs', 'monitoring']) {
  const fichier = `public/${page}.html`;
  if (!fs.existsSync(fichier)) { console.log('absent :', fichier); continue; }
  let texte = fs.readFileSync(fichier, 'utf8');
  if (texte.includes('nav.js')) { console.log('deja fait :', fichier); continue; }
  texte = texte.replace(/^[ \t]*<a href="\/">Colis<\/a>.*\r?\n/m, '');   // anciens liens
  texte = texte.replace('</body>', '  <script src="/nav.js"></script>\n</body>');
  fs.writeFileSync(fichier, texte);
  console.log('menu ajoute :', fichier);
}