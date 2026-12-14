import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

const icons = {
  contents: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
  previous: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
};

const corporateLinks = [
  { label: 'Learn JMP', href: 'https://community.jmp.com/t5/Learn-JMP/ct-p/learn-jmp' },
  { label: 'Get Support', href: 'https://community.jmp.com/t5/Support/ct-p/jmp-support' },
  { label: 'New in JMP', href: 'https://www.jmp.com/en_us/software/new-release/new-in-jmp.html' },
  { label: 'Community', href: 'https://community.jmp.com' },
  { label: 'Try JMP', href: 'https://www.jmp.com/en_us/download-jmp-free-trial.html', className: 'try-jmp' },
  { label: 'Buy JMP', href: 'https://www.jmp.com/en_us/software/buy-jmp.html', className: 'buy-jmp' },
];

function iconMarkup(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">${icons[name]}</svg>`;
}

function completeCorporateHeader(headerContent) {
  headerContent.classList.add('notPheader');

  const logo = headerContent.querySelector('.jmp-logo img, img');
  if (logo) {
    logo.src = '/blocks/header/jmp-logo.svg';
    logo.alt = 'JMP Statistical Discovery';
    logo.closest('a')?.classList.add('jmp-logo');
  }

  let menu = headerContent.querySelector('.header-menu');
  if (!menu) {
    menu = document.createElement('div');
    menu.className = 'header-menu';
    headerContent.append(menu);
  }
  if (menu.querySelector('a[href]')) return;

  const list = document.createElement('ul');
  corporateLinks.forEach(({ label, href, className }) => {
    const item = document.createElement('li');
    if (className) item.className = className;
    const link = document.createElement('a');
    link.href = href;
    link.target = '_parent';
    link.textContent = label;
    item.append(link);
    list.append(item);
  });
  menu.replaceChildren(list);
  // eslint-disable-next-line no-console
  console.warn('Header: imported language header has no links; restored the JMP menu.');
}

function createToolbarControl({
  label,
  icon,
  href,
  className,
}) {
  const control = href ? document.createElement('a') : document.createElement('button');
  control.className = `help-toolbar-control ${className}`;
  control.setAttribute('aria-label', label);
  control.title = label;
  if (href) control.href = href;
  else control.type = 'button';
  control.innerHTML = iconMarkup(icon);
  return control;
}

async function loadSearchIndex(versionPrefix) {
  const response = await fetch(`/search-index${versionPrefix}.json`);
  if (!response.ok) {
    throw new Error(`Search index request failed: ${response.status}`);
  }
  const index = await response.json();
  if (index?.version !== 1 || !Array.isArray(index.entries)) {
    throw new Error('Search index has an unsupported format.');
  }
  if (index.entries.some((entry) => (
    typeof entry?.path !== 'string'
    || typeof entry.title !== 'string'
    || typeof entry.text !== 'string'
  ))) {
    throw new Error('Search index contains an invalid entry.');
  }
  return index.entries;
}

function searchTokens(query) {
  return [...new Set(query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [])];
}

function rankSearchEntry(entry, tokens, phrase) {
  const title = entry.title.toLocaleLowerCase();
  const description = (entry.description || '').toLocaleLowerCase();
  const text = entry.text.toLocaleLowerCase();
  const includesToken = (token) => (
    title.includes(token) || description.includes(token) || text.includes(token)
  );
  if (!tokens.every(includesToken)) return 0;
  const score = tokens.reduce((total, token) => (
    total
    + (title.includes(token) ? 12 : 0)
    + (description.includes(token) ? 4 : 0)
    + (text.includes(token) ? 1 : 0)
  ), 0);
  return score + (phrase && text.includes(phrase) ? 2 : 0);
}

function searchExcerpt(text, tokens, maxLength = 180) {
  const lowerText = text.toLocaleLowerCase();
  const positions = tokens
    .map((token) => lowerText.indexOf(token))
    .filter((index) => index >= 0);
  if (!positions.length) return '';
  const firstMatch = Math.min(...positions);
  const start = Math.max(0, firstMatch - Math.floor(maxLength / 3));
  const end = Math.min(text.length, start + maxLength);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

function createSearch(versionPrefix) {
  const container = document.createElement('div');
  container.className = 'help-search';

  const button = createToolbarControl({
    label: 'Search help',
    icon: 'search',
    className: 'help-toolbar-search',
  });
  button.setAttribute('aria-expanded', 'false');

  const panel = document.createElement('div');
  panel.className = 'help-search-panel';
  panel.id = 'help-search-panel';
  panel.hidden = true;
  button.setAttribute('aria-controls', panel.id);
  const form = document.createElement('form');
  form.setAttribute('role', 'search');
  const input = document.createElement('input');
  input.type = 'search';
  input.name = 'q';
  input.placeholder = 'Search JMP Help';
  input.setAttribute('aria-label', 'Search JMP Help');
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = 'Search';
  const results = document.createElement('ul');
  results.className = 'help-search-results';
  results.setAttribute('aria-live', 'polite');
  form.append(input, submit);
  panel.append(form, results);
  container.append(button, panel);

  let indexPromise;
  const close = () => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  };
  const renderResults = (entries, query) => {
    results.replaceChildren();
    const tokens = searchTokens(query);
    if (!tokens.length) return;
    const normalizedQuery = query.toLocaleLowerCase().trim();
    const matches = entries
      .filter((entry) => entry.path.startsWith(`${versionPrefix}/`))
      .map((entry) => ({ entry, score: rankSearchEntry(entry, tokens, normalizedQuery) }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, 10)
      .map(({ entry }) => entry);
    if (!matches.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No matching help pages.';
      results.append(empty);
      return;
    }
    matches.forEach((entry) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = entry.path;
      link.textContent = entry.title || entry.path;
      item.append(link);
      const excerptText = searchExcerpt(entry.text, searchTokens(query));
      if (excerptText) {
        const excerpt = document.createElement('p');
        excerpt.textContent = excerptText;
        item.append(excerpt);
      }
      results.append(item);
    });
  };

  button.addEventListener('click', () => {
    const isOpen = !panel.hidden;
    panel.hidden = isOpen;
    button.setAttribute('aria-expanded', String(!isOpen));
    if (!isOpen) input.focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    results.querySelector('a')?.click();
  });
  input.addEventListener('input', async () => {
    const query = input.value.trim().toLowerCase();
    results.replaceChildren();
    if (!searchTokens(query).length) return;
    try {
      indexPromise ||= loadSearchIndex(versionPrefix);
      const entries = await indexPromise;
      if (input.value.trim().toLowerCase() !== query) return;
      renderResults(entries, query);
    } catch (error) {
      indexPromise = null;
      const message = document.createElement('li');
      message.textContent = 'Search is unavailable. Please try again later.';
      results.replaceChildren(message);
      // eslint-disable-next-line no-console
      console.error('Help search failed', error);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      close();
      button.focus();
    }
  });

  return container;
}

function createHelpToolbar(versionPrefix) {
  const toolbar = document.createElement('div');
  toolbar.className = 'help-toolbar';
  toolbar.setAttribute('role', 'navigation');
  toolbar.setAttribute('aria-label', 'Help navigation');

  const contents = createToolbarControl({
    label: 'Open table of contents',
    icon: 'contents',
    className: 'help-toolbar-contents',
  });
  const hasSideNav = Boolean(document.querySelector('.side-nav'));
  contents.setAttribute(
    'aria-expanded',
    String(hasSideNav && window.matchMedia('(min-width: 900px)').matches),
  );
  contents.setAttribute('aria-controls', 'side-nav-panel');
  contents.hidden = !hasSideNav;
  contents.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('jmp-help:toggle-contents', {
      detail: { trigger: contents },
    }));
  });

  const previous = getMetadata('previous');
  const next = getMetadata('next');
  const previousLink = createToolbarControl({
    label: 'Previous page',
    icon: 'previous',
    href: previous ? `${versionPrefix}${previous}` : undefined,
    className: 'help-toolbar-previous',
  });
  const nextLink = createToolbarControl({
    label: 'Next page',
    icon: 'next',
    href: next ? `${versionPrefix}${next}` : undefined,
    className: 'help-toolbar-next',
  });
  if (!previous) {
    previousLink.disabled = true;
    previousLink.setAttribute('aria-disabled', 'true');
  }
  if (!next) {
    nextLink.disabled = true;
    nextLink.setAttribute('aria-disabled', 'true');
  }

  const home = createToolbarControl({
    label: 'JMP Help home',
    icon: 'home',
    href: `${versionPrefix}/index`,
    className: 'help-toolbar-home',
  });
  toolbar.append(contents, createSearch(versionPrefix), previousLink, nextLink, home);
  return toolbar;
}

/**
 * Loads the language-level corporate header and version-specific Help toolbar.
 * @param {Element} block The header block element
 */
export default async function decorate(block) {
  const navMeta = getMetadata('nav');
  const metadataNavPath = navMeta
    ? new URL(navMeta, window.location).pathname.replace(/\/$/, '')
    : '';
  const pathSegments = window.location.pathname.split('/').filter(Boolean);
  const language = pathSegments[0] || document.documentElement.lang || 'en';
  const navPath = metadataNavPath.split('/').filter(Boolean).length === 2
    ? metadataNavPath
    : `/${language}/nav`;
  const versionMeta = getMetadata('version');
  const versionPrefix = versionMeta
    ? new URL(versionMeta, window.location).pathname.replace(/\/$/, '')
    : `/${pathSegments.slice(0, 2).join('/')}`;
  const fragment = await loadFragment(navPath);

  block.textContent = '';
  const headerContent = fragment?.querySelector('.notPheader')
    || fragment?.querySelector('.header-menu')?.parentElement;
  if (!headerContent) {
    block.textContent = 'JMP Help header is unavailable.';
    // eslint-disable-next-line no-console
    console.error(`Header: language-level fragment not found at "${navPath}".`);
    return;
  }

  const logoLink = fragment.querySelector('.jmp-logo img, a img')?.closest('a');
  if (logoLink && !headerContent.contains(logoLink)) {
    headerContent.prepend(logoLink);
  }

  completeCorporateHeader(headerContent);
  const navWrapper = document.createElement('div');
  navWrapper.className = 'nav-wrapper';
  const corporateNav = document.createElement('nav');
  corporateNav.className = 'jmp-corporate-nav';
  corporateNav.setAttribute('aria-label', 'JMP corporate navigation');
  corporateNav.append(headerContent);
  navWrapper.append(corporateNav, createHelpToolbar(versionPrefix));
  block.append(navWrapper);
}
