import type { MoveCategory } from "../../../domain/battle/types.js";

export type PokeballVisualState = "alive" | "active" | "fainted";

export type UiIconName =
  | "pokeball"
  | "sword"
  | "switch"
  | "log"
  | "soundOn"
  | "soundOff"
  | "cpu"
  | "radar"
  | "pvp"
  | "copy"
  | "check"
  | "share"
  | "trophy"
  | "skull"
  | "handshake"
  | "flag"
  | "info"
  | "sparkle"
  | "close"
  | "eye";

const UI_ICON_PATHS: Record<UiIconName, string> = {
  pokeball:
    '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.8 12h6.2m6 0h6.2" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="2"/>',
  sword:
    '<path d="M14.5 3.5L20.5 3.5L20.5 9.5L11 19L5 13L14.5 3.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3.5 20.5L7.5 16.5M6 12L12 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  switch:
    '<path d="M4 8h13m0 0l-3.5-3.5M17 8l-3.5 3.5M20 16H7m0 0l3.5-3.5M7 16l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  log: '<rect x="4" y="3" width="16" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  soundOn:
    '<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  soundOff:
    '<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  cpu: '<rect x="5" y="6" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 11h1.5M13.5 11H15M9 15h6M12 3v3M3 10h2M3 14h2M19 10h2M19 14h2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  radar:
    '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M12 12l5.5-5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  pvp: '<path d="M5 4l6 6M19 4l-6 6M7 14l-3 3 3 3M17 14l3 3-3 3M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 15H5a2 2 0 01-2-2V5a2 2 0 012-2h8a2 2 0 012 2v1" fill="none" stroke="currentColor" stroke-width="2"/>',
  check:
    '<path d="M4.5 12.5l5 5 10-10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  share:
    '<circle cx="18" cy="5" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="19" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4" stroke="currentColor" stroke-width="2"/>',
  trophy:
    '<path d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3M12 14v5M8 19h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  skull:
    '<path d="M5 11a7 7 0 0114 0c0 2.5-1.2 4.4-2.5 5.4V19a1 1 0 01-1 1h-7a1 1 0 01-1-1v-2.6C6.2 15.4 5 13.5 5 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.5" cy="11.5" r="1.4" fill="currentColor"/><circle cx="14.5" cy="11.5" r="1.4" fill="currentColor"/><path d="M10 17v3M14 17v3" stroke="currentColor" stroke-width="1.8"/>',
  handshake:
    '<path d="M3 12l4-4 4 2 4-2 6 4-4 5-3-1-2 2-3-1-6-5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  flag: '<path d="M5 20V4m0 0h11l-2.5 4.5L16 13H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  info: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v5M12 8h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  sparkle:
    '<path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" fill="currentColor"/>',
  close:
    '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="2"/>',
};

export function uiIcon(name: UiIconName, className = "ui-icon"): string {
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${UI_ICON_PATHS[name]}</svg>`;
}

export function pokeballIcon(state: PokeballVisualState): string {
  return `<svg class="pokeball-pip is-${state}" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
    <path class="pb-top" d="M2 9a7 7 0 0114 0z"/>
    <path class="pb-bottom" d="M2 9a7 7 0 0014 0z"/>
    <line class="pb-band" x1="1.8" y1="9" x2="16.2" y2="9" stroke-width="1.8"/>
    <circle class="pb-ring" cx="9" cy="9" r="7" fill="none" stroke-width="1.5"/>
    <circle class="pb-center" cx="9" cy="9" r="2.4" stroke-width="1.5"/>
  </svg>`;
}

export function moveCategoryIcon(category: MoveCategory): string {
  if (category === "physical") {
    return `<svg class="cat-icon is-physical" viewBox="0 0 20 14" aria-hidden="true" focusable="false">
      <polygon points="10,1 12.4,4.4 17.5,2.5 15,6.8 19,9.5 14,10 15.2,13.4 10,11 4.8,13.4 6,10 1,9.5 5,6.8 2.5,2.5 7.6,4.4"/>
    </svg>`;
  }

  if (category === "special") {
    return `<svg class="cat-icon is-special" viewBox="0 0 20 14" aria-hidden="true" focusable="false">
      <ellipse cx="10" cy="7" rx="8.2" ry="5.4" fill="none" stroke="currentColor" stroke-width="1.6"/>
      <ellipse cx="10" cy="7" rx="4.8" ry="3.1" fill="none" stroke="currentColor" stroke-width="1.6"/>
      <circle cx="10" cy="7" r="1.4" fill="currentColor"/>
    </svg>`;
  }

  return `<svg class="cat-icon is-status" viewBox="0 0 20 14" aria-hidden="true" focusable="false">
    <path d="M2.5 7a7.5 5.2 0 0115 0 7.5 5.2 0 01-15 0z" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <path d="M10 1.9a3.2 2.55 0 010 5.1 3.2 2.55 0 000 5.1 7.5 5.2 0 010-10.2z" fill="currentColor"/>
  </svg>`;
}
