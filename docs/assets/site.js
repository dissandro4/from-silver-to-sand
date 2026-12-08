const viewer = document.querySelector('#photo-viewer');

if (viewer && typeof viewer.showModal === 'function') {
  const links = [...document.querySelectorAll('[data-view-photo]')];
  const photo = viewer.querySelector('img');
  const caption = viewer.querySelector('.viewer-credit');
  const previous = viewer.querySelector('[data-previous]');
  const next = viewer.querySelector('[data-next]');
  let current = 0;
  let opener;

  function showPhoto(position) {
    if (position < 0 || position >= links.length) return;
    const link = links[position];
    current = position;
    photo.src = link.href;
    photo.alt = link.querySelector('img').alt;
    caption.textContent = link.closest('figure').querySelector('figcaption').innerText.trim().replace(/\s*\n\s*/g, ' — ');
    previous.disabled = position === 0;
    next.disabled = position === links.length - 1;
  }

  for (const [position, link] of links.entries()) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      opener = link;
      showPhoto(position);
      viewer.showModal();
      viewer.querySelector('[data-close]').focus();
    });
  }

  previous.addEventListener('click', () => showPhoto(current - 1));
  next.addEventListener('click', () => showPhoto(current + 1));
  viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') showPhoto(current - 1);
    if (event.key === 'ArrowRight') showPhoto(current + 1);
  });
  viewer.addEventListener('close', () => opener?.focus());
}
