// Applies the saved theme before first paint (kept external so the page needs no inline script under CSP).
try { if (localStorage.getItem('vidya-theme') === 'dark') { document.documentElement.dataset.theme = 'dark'; document.querySelector('meta[name=theme-color]').setAttribute('content', '#0d0d0d'); } } catch (e) { /* ignore */ }
