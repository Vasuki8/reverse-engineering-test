/** Arrow-key movement for toolbars and menus where the browser lacks `focusgroup`. */
export const supportRoving = (): void => {
  if ('focusGroup' in HTMLElement.prototype) return;
  for (const group of document.querySelectorAll<HTMLElement>('[focusgroup]')) {
    const kind = group.getAttribute('focusgroup')!;
    const menu = kind.startsWith('menu');
    const tabs = kind.startsWith('tablist');
    const items = (): HTMLElement[] =>
      [...group.querySelectorAll<HTMLElement>('button, input, select, a')].filter(
        (el) => !(el as HTMLButtonElement).disabled && el.checkVisibility(),
      );
    if (menu) {
      group.setAttribute('role', 'menu');
      for (const el of group.querySelectorAll('button, a')) el.setAttribute('role', 'menuitem');
    }
    if (tabs) group.setAttribute('role', 'tablist');
    const settle = (active?: HTMLElement): void => {
      const list = items();
      const current =
        (tabs ? list.find((el) => el.getAttribute('aria-selected') === 'true') : active) ?? list.find((el) => el.tabIndex === 0) ?? list[0];
      for (const el of group.querySelectorAll<HTMLElement>('button, input, select, a')) el.tabIndex = el === current ? 0 : -1;
    };
    settle();
    // Buttons turn on and off with the document, so keep one of the live ones reachable.
    new MutationObserver(() => settle()).observe(group, { subtree: true, attributeFilter: ['disabled', 'hidden', 'aria-selected'] });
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

/** Closes simple windows with a click beside them where the browser lacks `closedby`. */
export const supportDialogs = (): void => {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
    dialog.addEventListener('click', (e) => {
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom)) dialog.close();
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

/** Opens menus where the browser lacks `commandfor`, and places them where it lacks anchors. */
export const supportMenus = (): void => {
  const commands = 'commandForElement' in HTMLButtonElement.prototype;
  const anchors = CSS.supports('position-area', 'block-end');
  if (commands && anchors) return;
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[command="toggle-popover"]')) {
    const menu = document.getElementById(button.getAttribute('commandfor')!)!;
    if (!commands) button.popoverTargetElement = menu;
    if (anchors) continue;
    menu.addEventListener('toggle', () => {
      const from = button.getBoundingClientRect();
      const { width, height } = menu.getBoundingClientRect();
      const below = from.bottom + 4 + height < innerHeight;
      menu.style.left = `${Math.max(4, Math.min(from.left, innerWidth - width - 4))}px`;
      menu.style.top = `${below ? from.bottom + 4 : Math.max(4, from.top - height - 4)}px`;
      menu.style.margin = '0';
    });
  }
};
