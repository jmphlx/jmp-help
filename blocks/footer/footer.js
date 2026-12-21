import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

const legalLinks = ['Terms of Use', 'Privacy Statement', 'Contact Us'];

function createFooterCommunity(fragment) {
  const existingCommunity = fragment.querySelector('.footer-community');
  if (existingCommunity) return existingCommunity;

  const paragraph = [...fragment.querySelectorAll('p')].find((item) => (
    item.textContent.includes('Want more information?')
  ));
  if (!paragraph) return null;

  const community = document.createElement('div');
  community.className = 'footer-community';
  community.append(paragraph.cloneNode(true));
  return community;
}

function createFooterMenu(fragment) {
  const existingMenu = fragment.querySelector('.footer-menu');
  if (existingMenu) return existingMenu;

  const copyright = [...fragment.querySelectorAll('p')].find((paragraph) => (
    paragraph.textContent.includes('JMP Statistical Discovery LLC.')
  ));
  const links = new Map(
    [...fragment.querySelectorAll('a[href]')].map((link) => [link.textContent.trim(), link]),
  );
  if (!copyright || legalLinks.some((label) => !links.has(label))) return null;

  const menu = document.createElement('div');
  menu.className = 'footer-menu';
  const list = document.createElement('ul');
  const copyrightItem = document.createElement('li');
  copyrightItem.textContent = copyright.textContent.trim();
  list.append(copyrightItem);
  legalLinks.forEach((label) => {
    const item = document.createElement('li');
    const link = links.get(label).cloneNode(true);
    link.target = '_blank';
    item.append(link);
    list.append(item);
  });
  menu.append(list);
  return menu;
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
  footer.append(footerMenu);
  block.append(footer);
}
