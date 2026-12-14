import type { Page } from '@playwright/test';

export async function overflowOf(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const limit = root.clientWidth;
    const offenders = [...document.body.querySelectorAll('*')]
      .filter((element) => {
        for (
          let parent = element.parentElement;
          parent && parent !== document.body;
          parent = parent.parentElement
        ) {
          if (getComputedStyle(parent).overflowX !== 'visible') return false;
        }
        return Math.round(element.getBoundingClientRect().right) > limit;
      })
      .slice(0, 5)
      .map(
        (element) =>
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)}`,
      );
    return { scrollWidth: root.scrollWidth, clientWidth: limit, offenders };
  });
}
