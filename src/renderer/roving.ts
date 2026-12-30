/** Arrow-key movement for toolbars and menus where the browser lacks `focusgroup`. */
export const supportRoving = (): void => {
  if ('focusGroup' in HTMLElement.prototype) return;
  for (const group of document.querySelectorAll<HTMLElement>('[focusgroup]')) {
    const menu = group.getAttribute('focusgroup')!.startsWith('menu');
    const items = (): HTMLElement[] =>
      [...group.querySelectorAll<HTMLElement>('button, input, select')].filter(
        (el) => !(el as HTMLButtonElement).disabled && el.checkVisibility(),
      );
    if (menu) {
      group.setAttribute('role', 'menu');
      for (const el of group.querySelectorAll('button')) el.setAttribute('role', 'menuitem');
    }
    const settle = (active?: HTMLElement): void => {
      const list = items();
      const current = active ?? list.find((el) => el.tabIndex === 0) ?? list[0];
      for (const el of group.querySelectorAll<HTMLElement>('button, input, select')) el.tabIndex = el === current ? 0 : -1;
    };
    settle();
    // Buttons turn on and off with the document, so keep one of the live ones reachable.
    new MutationObserver(() => settle()).observe(group, { subtree: true, attributeFilter: ['disabled', 'hidden'] });
    group.addEventListener('focusin', (e) => settle(e.target as HTMLElement));
    group.addEventListener('keydown', (e) => {
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      if (at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      const [next, previous] = menu ? ['ArrowDown', 'ArrowUp'] : ['ArrowRight', 'ArrowLeft'];
      const to =
        e.key === next ? (at + 1) % list.length
        : e.key === previous ? (at - 1 + list.length) % list.length
        : e.key === 'Home' ? 0
        : e.key === 'End' ? list.length - 1
        : -1;
      if (to < 0) return;
      e.preventDefault();
      list[to]!.focus();
    });
  }
};

/** Upgrades `title` hints to tooltips that also show on keyboard focus. */
export const upgradeTooltips = (): void => {
  if (!('interestForElement' in HTMLButtonElement.prototype) || !CSS.supports('position-area', 'block-end')) return;
  document.querySelectorAll<HTMLButtonElement>('button[title]').forEach((button, i) => {
    const tip = Object.assign(document.createElement('div'), { id: `tip-${i}`, className: 'tip', textContent: button.title });
    tip.popover = 'hint';
    if (button.closest('#dock')) tip.dataset.above = '';
    if (!button.getAttribute('aria-label') && !button.textContent!.trim()) button.setAttribute('aria-label', button.title);
    button.setAttribute('interestfor', tip.id);
    button.removeAttribute('title');
    document.body.append(tip);
  });
};
