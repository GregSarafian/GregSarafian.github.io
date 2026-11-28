// GitHub Pages serves the UI; the API runs on your server.
window.UNITS_API = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? location.origin : 'https://sarafian-units.sarafian-units.workers.dev';
