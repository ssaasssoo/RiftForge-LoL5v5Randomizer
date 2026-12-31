const CDRAGON_POSITION_BASE =
  'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-clash/global/default/assets/images/position-selector/positions';

export const ROLE_ICON_URLS = {
  TOP: `${CDRAGON_POSITION_BASE}/icon-position-top.png`,
  JUNGLE: `${CDRAGON_POSITION_BASE}/icon-position-jungle.png`,
  MID: `${CDRAGON_POSITION_BASE}/icon-position-middle.png`,
  ADC: `${CDRAGON_POSITION_BASE}/icon-position-bottom.png`,
  SUPPORT: `${CDRAGON_POSITION_BASE}/icon-position-utility.png`,
};

export const ROLE_ICONS = {
  TOP: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 17V4H17L14 7H7V14L4 17Z" fill="currentColor"/>
    <path d="M20 7V20H7L10 17H17V10L20 7Z" fill="currentColor" opacity="0.32"/>
    <rect x="9.5" y="9.5" width="5" height="5" fill="currentColor" opacity="0.65"/>
  </svg>`,
  JUNGLE: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.5C10 6.5 9.2 10 9.5 14C10.5 16.5 11.4 18.8 12 21.5C12.6 18.8 13.5 16.5 14.5 14C14.8 10 14 6.5 12 2.5Z" fill="currentColor"/>
    <path d="M4.5 8.5C7 10.5 8.5 13 8.8 16.5C6.2 15.2 4.7 12.4 4.5 8.5Z" fill="currentColor" opacity="0.82"/>
    <path d="M19.5 8.5C17 10.5 15.5 13 15.2 16.5C17.8 15.2 19.3 12.4 19.5 8.5Z" fill="currentColor" opacity="0.82"/>
  </svg>`,
  MID: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 17.5L17.5 4H20V6.5L6.5 20H4V17.5Z" fill="currentColor"/>
    <path d="M4 11V4H11L8.5 6.5H6.5V8.5L4 11Z" fill="currentColor" opacity="0.35"/>
    <path d="M20 13V20H13L15.5 17.5H17.5V15.5L20 13Z" fill="currentColor" opacity="0.35"/>
  </svg>`,
  ADC: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 7V20H7L10 17H17V10L20 7Z" fill="currentColor"/>
    <path d="M4 17V4H17L14 7H7V14L4 17Z" fill="currentColor" opacity="0.32"/>
    <rect x="9.5" y="9.5" width="5" height="5" fill="currentColor" opacity="0.65"/>
  </svg>`,
  SUPPORT: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 4L14.5 9.5L12 19.5L9.5 9.5L12 4Z" fill="currentColor"/>
    <path d="M3.5 9H8.5L7.5 12.5L4.5 12L3.5 9Z" fill="currentColor" opacity="0.85"/>
    <path d="M20.5 9H15.5L16.5 12.5L19.5 12L20.5 9Z" fill="currentColor" opacity="0.85"/>
    <circle cx="12" cy="5.5" r="1.5" fill="currentColor"/>
  </svg>`,
};

export function createRoleIconElement(roleId, label = roleId) {
  const url = ROLE_ICON_URLS[roleId];
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = label;
    img.className = 'role-official-icon';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      if (img.parentElement && ROLE_ICONS[roleId]) {
        img.parentElement.innerHTML = ROLE_ICONS[roleId];
      }
    });
    return img;
  }
  const span = document.createElement('span');
  span.innerHTML = ROLE_ICONS[roleId] || '';
  return span;
}

export const UI_ICONS = {
  reroll: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 12A8 8 0 1 1 17.66 6.34" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M20 4V9H15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
};
