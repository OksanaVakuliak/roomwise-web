import type { Page } from '@playwright/test';

export async function allowSoftwareWebGl(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(
      this: HTMLCanvasElement,
      type: string,
      options?: unknown,
    ) {
      if (type === 'webgl' || type === 'webgl2') {
        return original.call(this, type, {
          ...(options as WebGLContextAttributes | undefined),
          failIfMajorPerformanceCaveat: false,
        });
      }
      return original.call(this, type, options as never);
    } as typeof original;
  });
}
