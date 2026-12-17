import { loadFragment } from '../fragment/fragment.js';

function showUnavailable(block, reason) {
  block.replaceChildren();
  const message = document.createElement('p');
  message.className = 'side-nav-error';
  message.textContent = 'Help navigation is unavailable.';
  block.append(message);
  // eslint-disable-next-line no-console
  console.error(`Side nav: ${reason}`);
}

function normalizePath(path) {
  return path.replace(/\/+$/, '').replace(/\.html$/i, '') || '/';
}

function buildNavigationList(sourceList, activeBook = '') {
  const list = document.createElement('ul');
  [...sourceList.children].forEach((item) => {
    if (item.tagName !== 'LI') return;

    const childList = [...item.children].find((child) => child.tagName === 'UL');
    const labelNode = [...item.childNodes].find((node) => (
      node !== childList && (node.nodeType !== Node.TEXT_NODE || node.textContent.trim())
    ));
    let link = null;
    if (labelNode instanceof Element) {
      link = labelNode.matches('a') ? labelNode : labelNode.querySelector('a');
    }
    const label = link?.textContent.trim()
      || labelNode?.textContent.trim().replace(/^<details>\s*/i, '').trim()
      || '';
    const navItem = document.createElement('li');

    if (childList) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      if (link) summary.append(link.cloneNode(true));
      else summary.textContent = label;
      const linkPath = link ? normalizePath(new URL(link.href, window.location.href).pathname) : '';
      details.open = Boolean(activeBook && linkPath.endsWith(`/catalog/${activeBook}`));
      details.append(summary, buildNavigationList(childList));
      navItem.append(details);
    } else if (link) {
      navItem.append(link.cloneNode(true));
    } else {
      navItem.textContent = label;
    }

    list.append(navItem);
  });
  return list;
}

function markCurrentPage(nav) {
  const currentPath = normalizePath(window.location.pathname);
  const currentLink = [...nav.querySelectorAll('a[href]')].find((link) => {
    const url = new URL(link.href, window.location.href);
    return url.origin === window.location.origin && normalizePath(url.pathname) === currentPath;
  });

  if (!currentLink) return;

  currentLink.setAttribute('aria-current', 'page');
  currentLink.closest('li')?.classList.add('is-current');
  let parentDetails = currentLink.closest('details');
  while (parentDetails) {
    parentDetails.open = true;
    parentDetails = parentDetails.parentElement.closest('details');
  }
}

function createPageLayout(block) {
  const section = block.closest('.side-nav-container');
  if (!section) return;

  const layout = document.createElement('div');
  layout.className = 'side-nav-layout';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'side-nav-toggle';
  toggle.setAttribute('aria-label', 'Open table of contents');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'side-nav-panel');
  const icon = document.createElement('span');
  icon.className = 'side-nav-toggle-icon';
  icon.setAttribute('aria-hidden', 'true');
  toggle.append(icon, 'Contents');

  const backdrop = document.createElement('button');
  backdrop.type = 'button';
  backdrop.className = 'side-nav-backdrop';
  backdrop.setAttribute('aria-label', 'Close table of contents');

  const rail = document.createElement('aside');
  rail.className = 'side-nav-rail';
  rail.id = 'side-nav-panel';
  const content = document.createElement('div');
  content.className = 'side-nav-content';
  const isDesktop = window.matchMedia('(min-width: 900px)');

  const closeMenu = (restoreFocus = true) => {
    layout.classList.remove('is-nav-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open table of contents');
    const isExpanded = isDesktop.matches && !layout.classList.contains('is-nav-collapsed');
    document.querySelector('.help-toolbar-contents')?.setAttribute('aria-expanded', String(isExpanded));
    // eslint-disable-next-line no-use-before-define
    window.removeEventListener('keydown', onKeyDown);
    if (restoreFocus) {
      (document.querySelector('.help-toolbar-contents') || toggle).focus();
    }
  };
  const onKeyDown = (event) => {
    if (event.key === 'Escape') closeMenu();
  };

  toggle.addEventListener('click', () => {
    const isOpen = layout.classList.toggle('is-nav-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.setAttribute('aria-label', isOpen ? 'Close table of contents' : 'Open table of contents');
    document.querySelector('.help-toolbar-contents')?.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      window.addEventListener('keydown', onKeyDown);
      rail.querySelector('a')?.focus();
    } else {
      window.removeEventListener('keydown', onKeyDown);
    }
  });
  backdrop.addEventListener('click', () => closeMenu());
  document.addEventListener('jmp-help:toggle-contents', (event) => {
    if (isDesktop.matches) {
      const isCollapsed = layout.classList.toggle('is-nav-collapsed');
      event.detail?.trigger?.setAttribute('aria-expanded', String(!isCollapsed));
    } else {
      toggle.click();
    }
  });
  rail.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) closeMenu();
  });
  isDesktop.addEventListener('change', () => {
    layout.classList.remove('is-nav-collapsed');
    closeMenu(false);
  });

  [...section.children].forEach((child) => {
    if (child.contains(block)) {
      block.remove();
      if (child !== block && child.childNodes.length > 0) content.append(child);
    } else {
      content.append(child);
    }
  });

  rail.append(block);
  layout.append(toggle, backdrop, rail, content);
  section.append(layout);
}

/**
 * Loads the combined library navigation and expands the active book and page path.
 * @param {Element} block The side-nav block element
 */
export default async function decorate(block) {
  const row = block.firstElementChild;
  const cells = row ? [...row.children] : [];
  const book = cells[0]?.textContent.trim();
  const prefix = cells[1]?.textContent.trim();
  const navPrefix = prefix?.replace(/\/+$/, '');

  if (
    !book
    || !/^[a-z0-9-]+$/i.test(book)
    || !navPrefix
    || !prefix.startsWith('/')
    || prefix.startsWith('//')
    || prefix.split('/').includes('..')
    || /[?#\\]/.test(prefix)
  ) {
    showUnavailable(block, 'The block needs a valid book key and URL prefix.');
    return;
  }

  const fragment = await loadFragment(`${navPrefix}/nav/library`);
  const sourceList = fragment?.querySelector('ul');
  if (!sourceList) {
    showUnavailable(block, 'Library navigation fragment not found.');
    return;
  }

  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Help topics');
  nav.append(buildNavigationList(sourceList, book));
  markCurrentPage(nav);
  block.replaceChildren(nav);
  createPageLayout(block);
}
