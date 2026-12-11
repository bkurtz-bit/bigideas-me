// Where the booking engine lives. Local testing uses wrangler dev on port 8787.
window.CAL_API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? 'http://localhost:8787'
  : 'https://bigideas-calendar.bekurtz.workers.dev';
