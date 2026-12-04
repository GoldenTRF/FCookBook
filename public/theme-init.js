/* Applied before the application module initializes. */
(() => {
  let theme = 'system';
  try {
    const saved = localStorage.getItem('fcookbook-theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
  } catch { /* Storage may be unavailable. */ }
  const dark = theme === 'dark' ||
    (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', Boolean(dark));
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
})();
