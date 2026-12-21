import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

const legalLinks = [
  { id: 'terms-of-use', href: 'https://www.sas.com/en_us/legal/copyright.html' },
  { id: 'privacy-statement', href: 'https://www.sas.com/privacy/' },
  { id: 'contact-us', href: 'https://www.jmp.com/en/company/contact' },
];

const communityHref = 'https://community.jmp.com/';

function findLink(fragment, { id, href }) {
  return [...fragment.querySelectorAll('a[href]')].find((link) => (
    (id && link.dataset.footerLink === id) || link.href === href
  ));
}

function createFooterCommunity(fragment) {
  const existingCommunity = fragment.querySelector(
    '.footer-community, [data-footer-role="community"]',
  );
  if (existingCommunity) {
    existingCommunity.classList.add('footer-community');
    return existingCommunity;
  }

  const communityLink = findLink(fragment, { href: communityHref });
  const paragraph = communityLink?.closest('p');
  if (!paragraph) return null;

  const community = document.createElement('div');
  community.className = 'footer-community';
  community.dataset.footerRole = 'community';
  community.append(paragraph.cloneNode(true));
  return community;
}

function createFooterMenu(fragment) {
  const existingMenu = fragment.querySelector('.footer-menu, [data-footer-role="legal"]');
  if (existingMenu) {
    existingMenu.classList.add('footer-menu');
    return existingMenu;
  }

  const links = legalLinks.map((item) => findLink(fragment, item));
  const copyright = fragment.querySelector('[data-footer-copyright]')
    || links[0]?.closest('p')?.previousElementSibling;
  if (!copyright || copyright.querySelector('a') || links.some((link) => !link)) return null;

  const menu = document.createElement('div');
  menu.className = 'footer-menu';
  menu.dataset.footerRole = 'legal';
  const list = document.createElement('ul');
  const copyrightItem = document.createElement('li');
  copyrightItem.dataset.footerCopyright = '';
  copyrightItem.textContent = copyright.textContent.trim();
  list.append(copyrightItem);
  legalLinks.forEach((linkData, index) => {
    const listItem = document.createElement('li');
    const link = links[index].cloneNode(true);
    link.dataset.footerLink = linkData.id;
    link.target = '_blank';
    listItem.append(link);
    list.append(listItem);
  });
  menu.append(list);
  return menu;
}

function createBackToTopButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'footer-back-to-top';
  button.setAttribute('aria-label', 'Back to top');
  button.title = 'Back to top';
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">'
    + '<path d="M12 19V5m-7 7 7-7 7 7"/></svg>';

  const updateVisibility = () => {
    button.classList.toggle('is-visible', window.scrollY > 80);
  };
  window.addEventListener('scroll', updateVisibility, { passive: true });
  button.addEventListener('click', () => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
    window.scrollTo({ top: 0, behavior });
  });
  updateVisibility();
  return button;
}

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  // load footer as fragment
  const footerMeta = getMetadata('footer');
  const footerPath = footerMeta ? new URL(footerMeta, window.location).pathname : '/footer';
  const fragment = await loadFragment(footerPath);

  // decorate footer DOM
  block.textContent = '';
  if (!fragment) {
    block.textContent = 'JMP Help footer is unavailable.';
    // eslint-disable-next-line no-console
    console.error(`Footer: fragment not found at "${footerPath}".`);
    return;
  }

  const footerCommunity = createFooterCommunity(fragment);
  const footerMenu = createFooterMenu(fragment);
  if (!footerCommunity || !footerMenu) {
    block.textContent = 'JMP Help footer is unavailable.';
    // eslint-disable-next-line no-console
    console.error('Footer: community or legal footer markup was not found.');
    return;
  }

  const footer = document.createElement('div');
  const pageContent = document.querySelector('.side-nav-content');
  if (pageContent) pageContent.append(footerCommunity);
  else footer.append(footerCommunity);
  footer.append(footerMenu, createBackToTopButton());
  block.append(footer);
}
