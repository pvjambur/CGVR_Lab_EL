// The bare address opens the landing page. Any query (?app, ?layout=..., ?demo=1) opens the app.
if (location.search.length > 1) import('./main.js');
else import('./landing/landing.js');
