/**
 * KPOPVERSE ARCHIVE — Application Bootstrap
 */
window.KPOPVERSE_UI = (function () {
  let toastTimer = null;

  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.display = 'none';
    }, 2800);
  }

  return { showToast };
})();

document.addEventListener('DOMContentLoaded', async () => {
  window.KPOPVERSE_GROUPS_UI.init();
  window.KPOPVERSE_COLLECTION.init();
  window.KPOPVERSE_NAV.init();
  window.KPOPVERSE_SPOTIFY.init();
  window.KPOPVERSE_DASHBOARD.init();
  window.KPOPVERSE_COMMENTS && window.KPOPVERSE_COMMENTS.init();
  window.KPOPVERSE_LYRICS && window.KPOPVERSE_LYRICS.init();


  // Rotating hero group logo overlay (every 6 seconds)
  const heroSlides = document.querySelectorAll('#heroLogoRotator .hero-logo-slide');
  if (heroSlides.length > 1) {
    let slideIdx = 0;
    setInterval(() => {
      heroSlides[slideIdx].classList.remove('active');
      slideIdx = (slideIdx + 1) % heroSlides.length;
      heroSlides[slideIdx].classList.add('active');
    }, 6000);
  }

  if (window.KPOPVERSE_SB) {
    await window.KPOPVERSE_SB.checkOwnerSession();
    window.KPOPVERSE_DASHBOARD.updateOwnerButton();
  }
});
