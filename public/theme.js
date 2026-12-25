// The saved theme before the first paint, so pages do not flash the default colours (same key and default as src/store/theme.jsx).
// A file rather than an inline script, so the Content-Security-Policy can stay script-src 'self'.
document.documentElement.setAttribute('data-theme', localStorage.getItem('merchantgo.theme') || 'light-default');
