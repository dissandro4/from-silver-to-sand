const reader = document.querySelector('.folio');
const control = name => reader.querySelector('[data-' + name + ']');
const viewport = reader.querySelector('.folio-viewport');
const pages = control('pages');
const status = control('status');
const compactScreen = matchMedia('(max-width: 690px)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pdfRoot = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';
let catalogue, requested = 1, doublePage = reader.dataset.layout === 'spread' && !compactScreen.matches, manualLayout = false, zoom = 1;
let revision = 0, renders = [], resizeFrame, gesture;

reader.hidden = false;
function pageStarts() {
  return Array.from({ length: catalogue.numPages }, (_, i) => i + 1)
    .filter(page => !doublePage || page === 1 || page % 2 === 0);
}

function updateControls(numbers) {
  const [first, second] = numbers;
  const range = second ? first + '–' + second : first;
  control('count').textContent = (second ? 'Pages ' : 'Page ') + range + ' / ' + catalogue.numPages;
  control('back').disabled = first === 1;
  control('forward').disabled = (second ?? first) === catalogue.numPages;
  control('layout').disabled = false;
  control('layout').setAttribute('aria-pressed', String(doublePage));
  control('progress').disabled = false;
  control('progress').max = catalogue.numPages;
  control('progress').value = requested;
  control('progress').setAttribute('aria-valuetext', (second ? 'Pages ' : 'Page ') + range);
  control('zoom-out').disabled = zoom === 1;
  control('zoom-in').disabled = zoom === 2;
  control('zoom-value').textContent = Math.round(zoom * 100) + '%';
  reader.toggleAttribute('data-zoomed', zoom > 1);
}

async function draw(direction = 0) {
  if (!catalogue) return;
  const current = ++revision;
  renders.forEach(task => task.cancel());
  renders = [];
  const first = doublePage && requested > 1 ? requested - requested % 2 : requested;
  const numbers = doublePage && first > 1 && first < catalogue.numPages ? [first, first + 1] : [first];
  updateControls(numbers);
  try {
    const documents = await Promise.all(numbers.map(number => catalogue.getPage(number)));
    if (current !== revision) return;
    const sizes = documents.map(page => page.getViewport({ scale: 1 }));
    const spreadWidth = sizes.reduce((width, page) => width + page.width, 0);
    const spreadHeight = Math.max(...sizes.map(page => page.height));
    const largestPage = Math.max(...sizes.map(page => page.width));
    const fit = Math.min(viewport.clientWidth / spreadWidth, viewport.clientHeight / spreadHeight);
    if (fit <= 0) return;
    const cssScale = fit * zoom;
    const pixelRatio = Math.min(devicePixelRatio || 1, 2, 2560 / (largestPage * cssScale));
    const canvases = documents.map((page, index) => {
      const canvas = document.createElement('canvas');
      const dimensions = page.getViewport({ scale: cssScale * pixelRatio });
      canvas.width = Math.max(1, Math.ceil(dimensions.width));
      canvas.height = Math.max(1, Math.ceil(dimensions.height));
      canvas.style.width = dimensions.width / pixelRatio + 'px';
      canvas.style.height = dimensions.height / pixelRatio + 'px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', reader.dataset.title + ', page ' + numbers[index]);
      renders.push(page.render({ canvas, viewport: dimensions }));
      return canvas;
    });
    await Promise.all(renders.map(task => task.promise));
    if (current !== revision) return;
    renders = [];
    pages.getAnimations().forEach(animation => animation.cancel());
    pages.replaceChildren(...canvases);
    status.hidden = true;
    pages.hidden = false;
    viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = Math.max(0, (viewport.scrollHeight - viewport.clientHeight) / 2);
    if (direction && !reduceMotion.matches) {
      pages.animate([
        { transformOrigin: direction > 0 ? 'left center' : 'right center', transform: 'perspective(1000px) rotateY(' + (-direction * 16) + 'deg)', opacity: .55 },
        { transform: 'none', opacity: 1 }
      ], { duration: 260, easing: 'ease-out' });
    }
  } catch {
    if (current !== revision) return;
    pages.hidden = true;
    status.hidden = false;
    status.textContent = 'This page could not be displayed. You can open the PDF above.';
  }
}

function goTo(page) {
  if (!catalogue) return;
  const next = Math.max(1, Math.min(catalogue.numPages, page));
  const direction = Math.sign(next - requested);
  requested = next;
  history.replaceState(null, '', '#page=' + requested);
  draw(direction);
}

function turn(direction) {
  if (!catalogue) return;
  const starts = pageStarts();
  const current = starts.findLastIndex(page => page <= requested);
  if (starts[current + direction] !== undefined) goTo(starts[current + direction]);
}

function setZoom(change) {
  zoom = Math.max(1, Math.min(2, zoom + change));
  draw();
}

control('back').addEventListener('click', () => turn(-1));
control('forward').addEventListener('click', () => turn(1));
control('progress').addEventListener('input', event => goTo(Number(event.currentTarget.value)));
control('layout').addEventListener('click', () => {
  manualLayout = true;
  doublePage = !doublePage;
  draw();
});
control('zoom-out').addEventListener('click', () => setZoom(-.25));
control('zoom-in').addEventListener('click', () => setZoom(.25));
control('fullscreen').addEventListener('click', async () => {
  if (document.fullscreenElement === reader) await document.exitFullscreen();
  else if (reader.classList.contains('folio-expanded')) reader.classList.remove('folio-expanded');
  else {
    try {
      if (!reader.requestFullscreen) throw new Error('Full screen unavailable');
      await reader.requestFullscreen();
    } catch {
      reader.classList.add('folio-expanded');
    }
  }
  syncFullScreen();
});

function syncFullScreen() {
  const expanded = document.fullscreenElement === reader || reader.classList.contains('folio-expanded');
  control('fullscreen').textContent = expanded ? 'Exit full screen' : 'Full screen';
}
document.addEventListener('fullscreenchange', syncFullScreen);
reader.addEventListener('keydown', event => {
  if (event.key === 'Escape' && reader.classList.contains('folio-expanded')) {
    reader.classList.remove('folio-expanded');
    syncFullScreen();
  }
  if (event.target === control('progress') || event.altKey || event.ctrlKey || event.metaKey || !catalogue) return;
  const actions = { ArrowLeft: () => turn(-1), ArrowRight: () => turn(1), Home: () => goTo(1), End: () => goTo(catalogue.numPages) };
  if (Object.hasOwn(actions, event.key)) {
    event.preventDefault();
    actions[event.key]();
  }
});
viewport.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch' && event.isPrimary && zoom === 1) gesture = { x: event.clientX, y: event.clientY };
});
viewport.addEventListener('pointercancel', () => { gesture = undefined; });
viewport.addEventListener('pointerup', event => {
  if (!gesture) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  gesture = undefined;
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
});
compactScreen.addEventListener('change', event => {
  if (!manualLayout && reader.dataset.layout === 'spread') {
    doublePage = !event.matches;
    draw();
  }
});
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => draw());
}).observe(viewport);

function linkedPage() {
  return Number(new URLSearchParams(location.hash.slice(1)).get('page')) || 1;
}
window.addEventListener('hashchange', () => goTo(linkedPage()));

try {
  const pdfjs = await import(pdfRoot + 'legacy/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfRoot + 'legacy/build/pdf.worker.min.mjs';
  catalogue = await pdfjs.getDocument({
    url: reader.dataset.pdf, cMapUrl: pdfRoot + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: pdfRoot + 'standard_fonts/', wasmUrl: pdfRoot + 'wasm/'
  }).promise;
  requested = Math.max(1, Math.min(catalogue.numPages, Math.trunc(linkedPage())));
  draw();
} catch {
  status.textContent = 'The catalogue reader could not load. Open or download the PDF above.';
}
