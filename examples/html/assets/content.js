async function loadContent() {
  const request = await fetch('/content/home.json');
  if (!request.ok) throw new Error('Content unavailable');
  const content = await request.json();
  document.querySelector('[data-pageferry-field="title"]').textContent = content.title;
  document.querySelector('[data-pageferry-field="intro"]').textContent = content.intro;
  const url = new URL(content.photo, location.origin);
  if (url.protocol === 'https:' || url.origin === location.origin) {
    document.querySelector('[data-pageferry-field="photo"]').src = url.href;
  }
}
loadContent().then(() => {
  if (window.parent === window) return;
  const bridge = document.createElement('script');
  bridge.src = '/pageferry-preview.js';
  bridge.integrity = 'sha384-sIoyQV0VNVOZenWnKCbQUYzKaD/HZyIZyMbdmye+JSKJd8gAA/ZDOCJGdBfFTOLL';
  bridge.dataset.pageferryEditor = 'https://pageferry.app';
  document.head.append(bridge);
}).catch(() => { document.querySelector('#error').hidden = false; });
