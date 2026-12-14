const themeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyLegalTheme(systemChanged = false) {
  let dark = themeQuery.matches;
  try {
    const saved = localStorage.getItem('veedels-waechter-settings-v1');
    const settings = saved ? JSON.parse(saved) : null;
    if (settings && (settings.theme === 'light' || settings.theme === 'dark')) {
      if (!systemChanged && typeof settings.themeSystemDark === 'boolean' && settings.themeSystemDark === themeQuery.matches) {
        dark = settings.theme === 'dark';
      } else {
        settings.theme = 'system';
        settings.themeSystemDark = null;
        localStorage.setItem('veedels-waechter-settings-v1', JSON.stringify(settings));
      }
    }
  } catch (error) {
    console.warn('Darstellungseinstellung konnte nicht gelesen oder gespeichert werden.', error);
  }
  document.documentElement.classList.toggle('dark', dark);
}

applyLegalTheme();
themeQuery.addEventListener('change', () => applyLegalTheme(true));
