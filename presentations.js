// Native details and media controls work without JavaScript.
// This enhancement stops playback when the panel is closed.
document.querySelectorAll('.video-panel').forEach(panel => {
  const video = panel.querySelector('video');
  const summary = panel.querySelector('summary');
  panel.addEventListener('toggle', () => { if (!panel.open) video.pause(); });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.open) {
      event.preventDefault();
      video.pause();
      panel.open = false;
      summary.focus();
    }
  });
});
// A shared #video link opens the panel but never starts playback.
const openSharedVideo = () => {
  if (location.hash === '#video') {
    const panel = document.querySelector('.video-panel');
    if (panel) panel.open = true;
  }
};
openSharedVideo();
window.addEventListener('hashchange', openSharedVideo);
