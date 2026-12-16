/** Executed in the browser. Hidden forms, local scrollers and clipped content are distinct. */
export function captureReleaseSnapshot() {
  const root = document.documentElement;
  const norm = value => (value || '').replace(/\s+/g, ' ').trim();
  const visible = element => {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return !element.closest('[hidden],[aria-hidden="true"],.xy-sr-only') && box.width > 1 && box.height > 1 && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  };
  const content = document.querySelector('.xy-main') || document.querySelector('#mainContent') || document.body;
  const textOf = element => norm(element.innerText || element.textContent);
  const selector = element => element.tagName.toLowerCase() + (typeof element.className === 'string' ? '.' + element.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
  const findContainer = element => {
    for(let ancestor = element.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      const box = ancestor.getBoundingClientRect();
      if (box.left >= -1 && box.right <= root.clientWidth + 1) {
        if (['auto', 'scroll'].includes(style.overflowX)) return 'scroll';
        if (['clip', 'hidden'].includes(style.overflowX)) return 'clip';
      }
    }
    return null;
  };
  const overflow = [], clipped = [], smallTargets = [];
  for(const element of content.querySelectorAll('*')) {
    if (!visible(element)) continue;
    const box = element.getBoundingClientRect();
    if (box.right > root.clientWidth + 1 || box.left < -1) {
      const container = findContainer(element);
      if (container !== 'scroll' && element instanceof HTMLElement) {
        const entry = { selector: selector(element), left: Math.round(box.left), right: Math.round(box.right), text: textOf(element).slice(0, 65) };
        (container === 'clip' ? clipped : overflow).push(entry);
      }
    }
    if(element.matches('button,input,select,[role="button"],[role="tab"]') && !element.matches(':disabled') && box.top < innerHeight && box.bottom > 0 && box.right > 0 && box.left < root.clientWidth && (box.height < 40 || box.width < 40)) {
      smallTargets.push({ selector: selector(element), width: Math.round(box.width), height: Math.round(box.height), label: element.getAttribute('aria-label') || textOf(element).slice(0, 40) });
    }
  }
  const takeText = query => [...content.querySelectorAll(query)].filter(visible).map(textOf).filter(Boolean);
  const controls = [...content.querySelectorAll('select,[role="combobox"],.ant-select')].filter(visible).filter(element => !element.parentElement.closest('[role="combobox"],.ant-select'));
  return {
    url: location.href,
    title: document.title,
    viewport: { width: root.clientWidth, height: innerHeight },
    width: root.scrollWidth,
    horizontalOverflow: root.scrollWidth > root.clientWidth + 1,
    overflow: overflow.slice(0, 20), clipped: clipped.slice(0, 20), smallTargets: smallTargets.slice(0, 20),
    headings: takeText('h1,h2,h3,h4'),
    tabs: takeText('[role="tab"]'),
    buttons: takeText('button'),
    controls: controls.map(element => ({
      label: element.getAttribute('aria-label') || element.closest('label')?.innerText || element.labels?.[0]?.innerText || '',
      value: element.value ?? textOf(element),
      options: element.tagName === 'SELECT' ? [...element.options].map(option => ({ value: option.value, label: option.text })) : [],
    })),
    alerts: takeText('[role="alert"],.ant-message-error,.ant-notification-notice-error'),
    techniqueKind: content.querySelector('[data-technique-kind]')?.getAttribute('data-technique-kind') || null,
    text: norm(content.innerText),
    hasResult: [...content.querySelectorAll('[data-step="result"] .xy-panel-frame-body,.xuanyu-pd-pixel-table tbody tr[aria-selected],.pd-event-stream-card')]
      .some(element => visible(element) && !element.innerText.includes('你的故事，始于这一刻')),
  };
}

export function assessReleaseSnapshot(snapshot, { resultRequired = false, mobile = false } = {}) {
  const failures = [];
  if (!snapshot?.text || snapshot.text.length < 40) failures.push('empty-content');
  if (resultRequired && !snapshot?.hasResult) failures.push('missing-result');
  if (snapshot?.alerts?.length) failures.push('visible-error');
  if (snapshot?.horizontalOverflow || snapshot?.overflow?.length) failures.push('page-overflow');
  if (mobile && snapshot?.clipped?.length) failures.push('clipped-content');
  return { status: failures.length ? 'fail' : 'pass', failures };
}
