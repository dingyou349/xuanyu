// Interact with the visible Base UI select used by XQSelect.
const trigger = label => `[...document.querySelectorAll('[role="combobox"]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)})`;

export async function openXQSelect(page, label) {
  const control = trigger(label);
  await page.evaluate(`(()=>{const e=${control};if(!e)throw Error('Missing select: '+${JSON.stringify(label)});if(e.getAttribute('aria-expanded')!=='true')e.click();return true})()`);
  await page.waitFor(`${control}?.getAttribute('aria-expanded')==='true'&&[...document.querySelectorAll('[role="option"][data-value]')].some(e=>e.getClientRects().length)`, {label:`open ${label}`});
}

export async function listXQSelectOptions(page, label) {
  await openXQSelect(page, label);
  return page.evaluate(`[...document.querySelectorAll('[role="option"][data-value]')].filter(e=>e.getClientRects().length).map(e=>e.getAttribute('data-value'))`);
}

export async function chooseXQSelect(page, label, value, {alreadyOpen = false} = {}) {
  if (!alreadyOpen) await openXQSelect(page, label);
  const desired = String(value), control = trigger(label);
  await page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role="option"][data-value]')].find(e=>e.getClientRects().length&&e.getAttribute('data-value')===${JSON.stringify(desired)});if(!e||e.getAttribute('aria-disabled')==='true')throw Error('Missing or disabled option: '+${JSON.stringify(desired)});e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',button:0}));e.click();return true})()`);
  await page.waitFor(`${control}?.getAttribute('data-value')===${JSON.stringify(desired)}&&${control}?.getAttribute('aria-expanded')!=='true'`, {label:`select ${label}`});
}
