// SafeClick global frontend script.
// Handles shared UI behavior like the responsive navigation toggle.

document.addEventListener('DOMContentLoaded', () => {
  const navToggles = document.querySelectorAll('.nav-toggle');

  navToggles.forEach((toggle) => {
    const nav = toggle.closest('.navbar');
    const navLinks = nav ? nav.querySelector('.nav-links') : null;
    if (!navLinks) return;

    toggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });

    // Event delegation so links added dynamically (auth navbar updates) still close the menu.
    navLinks.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link) return;
      if (window.innerWidth <= 820) {
        navLinks.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('click', (event) => {
      if (window.innerWidth > 820) return;
      if (!nav.contains(event.target)) {
        navLinks.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  });
});
