try {
  const saved = localStorage.getItem('veedels-waechter-settings-v1');
  const theme = saved ? JSON.parse(saved)?.theme : 'system';
  const dark = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
} catch (error) {
  console.warn('Darstellungseinstellung konnte nicht gelesen werden.', error);
}
