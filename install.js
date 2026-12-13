(() => {
  const button = document.getElementById('menu-install');
  const hint = document.getElementById('install-note');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let pending = null;
  function clearInstall() {
    pending = null;
    button.hidden = true;
    hint.hidden = true;
  }
  window.addEventListener('beforeinstallprompt', event => {
    if (standalone.matches || navigator.standalone || typeof event.prompt !== 'function') return;
    pending = event;
    button.hidden = false;
    hint.hidden = true;
  });
  window.addEventListener('appinstalled', clearInstall);
  button.addEventListener('click', async () => {
    const event = pending;
    clearInstall();
    if (!event || standalone.matches || navigator.standalone) return;
    try {
      await event.prompt();
    } catch {
      hint.hidden = false;
    }
  });
})();
