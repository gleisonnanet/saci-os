const picker = document.querySelector('#local-media-file');
const player = picker.nextElementSibling;
let source;
picker.addEventListener('change', () => {
  const file = picker.files[0];
  if (!file) return;
  player.pause();
  if (source) URL.revokeObjectURL(source);
  source = URL.createObjectURL(file);
  player.src = source;
  player.play().catch(() => player.focus());
});
window.addEventListener('pagehide', () => {
  if (source) URL.revokeObjectURL(source);
});
