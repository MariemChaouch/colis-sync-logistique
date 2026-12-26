// Menu commun à toutes les pages
const pages = [
  ['/', 'Colis'],
  ['/tournees.html', 'Tournées'],
  ['/livreurs.html', 'Livreurs']
];
const actuelle = location.pathname === '/index.html' ? '/' : location.pathname;
document.body.insertAdjacentHTML('afterbegin',
  '<div class="d-print-none mb-4">' +
  '<div class="text-end"><a class="small text-secondary" href="/monitoring.html">Supervision technique</a></div>' +
  '<nav class="nav nav-pills nav-fill border rounded p-1">' +
  pages.map(([url, nom]) =>
    `<a class="nav-link ${url === actuelle ? 'active' : ''}" href="${url}">${nom}</a>`).join('') +
  '</nav></div>');