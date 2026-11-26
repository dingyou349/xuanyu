import { expect, it } from 'vitest';

it('matches rejected error messages in the DOM test environment', async () => {
  await expect(Promise.reject(new Error('expected rejection'))).rejects.toThrow('expected rejection');
});

it('provides the DOM matchers used by UI tests', () => {
  const element = document.createElement('button');
  document.body.append(element);
  expect(element).toBeInTheDocument();
  element.remove();
});
