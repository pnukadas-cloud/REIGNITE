export interface OptionStyle {
  symbol: string;
  label: string;
  border: string;
  bg: string;
  badgeBg: string;
  accentText: string;
  barBg: string;
  glow: string;
}

const OPTION_LOOK = {
  border: "border-gold/45 hover:border-champagne border-b-copper",
  bg: "bg-gradient-to-br from-ink via-card to-deep hover:from-edge hover:to-well",
  badgeBg: "bg-gold text-ink shadow-[0_0_16px_-2px_rgba(209,164,80,0.6)]",
  accentText: "text-gold",
  barBg: "bg-gradient-to-t from-copper to-gold",
  glow: "shadow-[0_12px_30px_-14px_rgba(209,164,80,0.4),inset_0_1px_0_rgba(255,245,225,0.12)] hover:shadow-[0_14px_34px_-10px_rgba(209,164,80,0.6)]",
};

export const OPTION_STYLES: OptionStyle[] = [
  { symbol: "▲", label: "A", ...OPTION_LOOK },
  { symbol: "◆", label: "B", ...OPTION_LOOK },
  { symbol: "●", label: "C", ...OPTION_LOOK },
  { symbol: "■", label: "D", ...OPTION_LOOK },
];
