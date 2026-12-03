import type { PokemonType, StatusCondition } from "../../../domain/battle/types.js";
import { escapeHtml } from "./dom.js";

export type BattleSide = "mine" | "rival";

export type VfxKind =
  | "lunge"
  | "beam"
  | "aura"
  | "hit"
  | "crit"
  | "protect"
  | "miss"
  | "immune"
  | "stat-up"
  | "stat-down"
  | "heal"
  | "status"
  | "switch"
  | "faint"
  | "ability";

export type FloatTone = "damage" | "crit" | "super" | "heal" | "neutral";

export interface StageVfxCue {
  kind: VfxKind;
  /** Primary actor or affected side. */
  side: BattleSide;
  /** Optional target side for directional projectiles/beams. */
  targetSide?: BattleSide | undefined;
  moveType?: PokemonType | undefined;
  status?: StatusCondition | undefined;
  floatText?: string | undefined;
  floatTone?: FloatTone | undefined;
  abilityName?: string | undefined;
  trainerName?: string | undefined;
}

export const TYPE_HEX: Record<string, string> = {
  normal: "#a8a77a",
  fire: "#f97316",
  water: "#3b82f6",
  electric: "#eab308",
  grass: "#22c55e",
  ice: "#38bdf8",
  fighting: "#dc2626",
  poison: "#a855f7",
  ground: "#d97706",
  flying: "#818cf8",
  psychic: "#ec4899",
  bug: "#84cc16",
  rock: "#b45309",
  ghost: "#7c3aed",
  dragon: "#4f46e5",
  steel: "#94a3b8",
  dark: "#475569",
  fairy: "#f472b6",
};

const STATUS_SYMBOL: Record<StatusCondition, { text: string; color: string }> = {
  burn: { text: "BRN", color: "#f97316" },
  paralysis: { text: "PAR", color: "#eab308" },
  poison: { text: "PSN", color: "#a855f7" },
  sleep: { text: "Zzz", color: "#94a3b8" },
  freeze: { text: "FRZ", color: "#38bdf8" },
};

export function typeHexColor(type: string | undefined): string {
  if (!type) return "#38bdf8";
  return TYPE_HEX[type.toLowerCase()] ?? "#38bdf8";
}

function renderBeamSvg(from: BattleSide, moveType: PokemonType | undefined): string {
  const color = typeHexColor(moveType);
  const dirClass = from === "mine" ? "dir-mine-to-rival" : "dir-rival-to-mine";
  const isElectric = moveType === "electric";
  const path = isElectric
    ? from === "mine"
      ? "M 24 78 L 42 62 L 38 56 L 60 42 L 56 36 L 78 24"
      : "M 78 24 L 60 38 L 64 44 L 42 58 L 46 64 L 24 78"
    : from === "mine"
      ? "M 24 76 Q 50 48 76 26"
      : "M 76 26 Q 50 52 24 76";

  return `<svg class="vfx-beam ${dirClass}" viewBox="0 0 100 100" preserveAspectRatio="none" style="--vfx-color: ${color}" aria-hidden="true">
    <path class="vfx-beam-glow" d="${path}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"/>
    <path class="vfx-beam-core" d="${path}" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round"/>
    <circle class="vfx-beam-orb" cx="${from === "mine" ? 76 : 24}" cy="${from === "mine" ? 26 : 76}" r="7" fill="${color}"/>
  </svg>`;
}

function renderImpactSvg(side: BattleSide, isCrit: boolean, moveType?: PokemonType): string {
  const color = isCrit ? "#facc15" : typeHexColor(moveType);
  return `<div class="vfx-anchor side-${side}">
    <svg class="vfx-impact ${isCrit ? "is-crit" : ""}" viewBox="0 0 80 80" style="--vfx-color: ${color}" aria-hidden="true">
      <circle class="vfx-ring" cx="40" cy="40" r="24" fill="none" stroke="${color}" stroke-width="${isCrit ? 5 : 3.5}"/>
      <polygon class="vfx-star" points="40,4 47,29 74,22 54,40 74,58 47,51 40,76 33,51 6,58 26,40 6,22 33,29" fill="${color}"/>
      <polygon class="vfx-star-inner" points="40,16 44,33 61,29 48,40 61,51 44,47 40,64 36,47 19,51 32,40 19,29 36,33" fill="#ffffff"/>
    </svg>
  </div>`;
}

function renderProtectDome(side: BattleSide): string {
  return `<div class="vfx-anchor side-${side}">
    <svg class="vfx-protect" viewBox="0 0 80 80" aria-hidden="true">
      <polygon points="40,6 70,22 70,58 40,74 10,58 10,22" fill="rgba(56, 189, 248, 0.24)" stroke="#38bdf8" stroke-width="3"/>
      <polygon points="40,14 62,26 62,54 40,66 18,54 18,26" fill="none" stroke="#e0f2fe" stroke-width="1.6"/>
    </svg>
  </div>`;
}

function renderAuraParticles(
  side: BattleSide,
  variant: "up" | "down" | "heal" | "aura",
  color: string,
): string {
  const glyph =
    variant === "up"
      ? "&#9650;"
      : variant === "down"
        ? "&#9660;"
        : variant === "heal"
          ? "+"
          : "&#10022;";
  return `<div class="vfx-anchor side-${side}">
    <div class="vfx-particles is-${variant}" style="--vfx-color: ${color}" aria-hidden="true">
      <span>${glyph}</span><span>${glyph}</span><span>${glyph}</span><span>${glyph}</span>
    </div>
  </div>`;
}

function renderStatusBurst(side: BattleSide, status: StatusCondition | undefined): string {
  const meta = status ? STATUS_SYMBOL[status] : { text: "!", color: "#f97316" };
  return `<div class="vfx-anchor side-${side}">
    <div class="vfx-status-burst" style="--vfx-color: ${meta.color}" aria-hidden="true">
      <span>${meta.text}</span><span>${meta.text}</span><span>${meta.text}</span>
    </div>
  </div>`;
}

function renderPokeballFlash(side: BattleSide): string {
  return `<div class="vfx-anchor side-${side}">
    <div class="vfx-pokeball-flash" aria-hidden="true"></div>
  </div>`;
}

function renderAbilityToast(cue: StageVfxCue): string {
  if (!cue.abilityName) return "";
  return `<div class="ability-banner side-${cue.side}" role="status">
    <span class="ability-banner-owner">${escapeHtml(cue.trainerName ?? "")}</span>
    <strong class="ability-banner-name">${escapeHtml(cue.abilityName)}</strong>
  </div>`;
}

function renderFloatCallout(cue: StageVfxCue): string {
  if (!cue.floatText) return "";
  const anchorSide = cue.targetSide ?? cue.side;
  const tone = cue.floatTone ?? "damage";
  return `<div class="vfx-float side-${anchorSide} tone-${tone}" aria-hidden="true">${escapeHtml(cue.floatText)}</div>`;
}

export function renderStageVfx(cue: StageVfxCue | null): string {
  if (!cue) return "";

  const parts: string[] = [];

  switch (cue.kind) {
    case "beam":
      parts.push(renderBeamSvg(cue.side, cue.moveType));
      break;
    case "hit":
      parts.push(renderImpactSvg(cue.side, false, cue.moveType));
      break;
    case "crit":
      parts.push(renderImpactSvg(cue.side, true, cue.moveType));
      break;
    case "protect":
      parts.push(renderProtectDome(cue.side));
      break;
    case "stat-up":
      parts.push(renderAuraParticles(cue.side, "up", "#38bdf8"));
      break;
    case "stat-down":
      parts.push(renderAuraParticles(cue.side, "down", "#f87171"));
      break;
    case "heal":
      parts.push(renderAuraParticles(cue.side, "heal", "#22c55e"));
      break;
    case "aura":
      parts.push(renderAuraParticles(cue.side, "aura", typeHexColor(cue.moveType)));
      break;
    case "status":
      parts.push(renderStatusBurst(cue.side, cue.status));
      break;
    case "switch":
      parts.push(renderPokeballFlash(cue.side));
      break;
    case "ability":
      parts.push(renderAbilityToast(cue));
      break;
    case "lunge":
    case "miss":
    case "immune":
    case "faint":
      break;
  }

  parts.push(renderFloatCallout(cue));
  return parts.join("");
}
