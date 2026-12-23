// Explanations occupy their own space beside the scene. A redraw must
// never restart the reveal or repeat an announcement while someone reads.
export function showFeedback(host, kind, heading, reason) {
  if (
    host.dataset.result === kind &&
    host.firstElementChild?.textContent === heading &&
    host.lastElementChild?.textContent === reason
  )
    return;
  const title = document.createElement('strong');
  title.textContent = heading;
  const detail = document.createElement('span');
  detail.textContent = reason;
  host.dataset.result = kind;
  host.replaceChildren(title, detail);
}

export function focusResult(element) {
  element.focus({ preventScroll: true });
  // On a short phone the controls that triggered the result may have
  // scrolled the start of the explanation out of view.
  const box = element.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) element.scrollIntoView({ block: 'nearest' });
}
