export interface AvatarPreset {
  id: string;
  name: string;
  image: string;
  ring: string;
  glow: string;
}

export const AVATARS: AvatarPreset[] = [
  {
    id: "bot",
    name: "Cyber Bot",
    image: "/avatars/bot.jpg",
    ring: "border-gold/80",
    glow: "shadow-[0_0_22px_-6px_rgba(209,164,80,0.65)]",
  },
  {
    id: "astro",
    name: "Cosmonaut",
    image: "/avatars/astro.jpg",
    ring: "border-gold/80",
    glow: "shadow-[0_0_22px_-6px_rgba(209,164,80,0.6)]",
  },
  {
    id: "ninja",
    name: "Shadow Ninja",
    image: "/avatars/ninja.jpg",
    ring: "border-copper/80",
    glow: "shadow-[0_0_22px_-6px_rgba(166,107,46,0.6)]",
  },
  {
    id: "owl",
    name: "Sage Owl",
    image: "/avatars/owl.jpg",
    ring: "border-champagne/80",
    glow: "shadow-[0_0_22px_-6px_rgba(242,215,164,0.55)]",
  },
  {
    id: "cat",
    name: "Glitch Cat",
    image: "/avatars/cat.jpg",
    ring: "border-gold/80",
    glow: "shadow-[0_0_22px_-6px_rgba(209,164,80,0.6)]",
  },
  {
    id: "dragon",
    name: "Code Dragon",
    image: "/avatars/dragon.jpg",
    ring: "border-ivory/80",
    glow: "shadow-[0_0_22px_-6px_rgba(255,245,225,0.55)]",
  },
  {
    id: "knight",
    name: "Bit Knight",
    image: "/avatars/knight.jpg",
    ring: "border-champagne/75",
    glow: "shadow-[0_0_22px_-6px_rgba(242,215,164,0.5)]",
  },
  {
    id: "panda",
    name: "Dev Panda",
    image: "/avatars/panda.jpg",
    ring: "border-ivory/75",
    glow: "shadow-[0_0_22px_-6px_rgba(255,245,225,0.5)]",
  },
  {
    id: "wolf",
    name: "Alpha Wolf",
    image: "/avatars/wolf.jpg",
    ring: "border-gold/80",
    glow: "shadow-[0_0_22px_-6px_rgba(209,164,80,0.6)]",
  },
  {
    id: "crown",
    name: "Apex Lion",
    image: "/avatars/crown.jpg",
    ring: "border-champagne/85",
    glow: "shadow-[0_0_24px_-5px_rgba(242,215,164,0.7)]",
  },
];

const EXTRA_COMPAT: Record<string, AvatarPreset> = {
  rocket: {
    id: "rocket",
    name: "Orbiter",
    image: "/avatars/rocket.jpg",
    ring: "border-copper/80",
    glow: "shadow-[0_0_22px_-6px_rgba(166,107,46,0.6)]",
  },
  mage: AVATARS[3], // maps smoothly to Sage Owl
};

const AVATAR_MAP = new Map<string, AvatarPreset>([
  ...AVATARS.map((a): [string, AvatarPreset] => [a.id, a]),
  ...Object.entries(EXTRA_COMPAT),
]);

export function sanitizeAvatarId(raw: unknown): string {
  const clean = String(raw ?? "").trim().toLowerCase();
  return AVATAR_MAP.has(clean) ? clean : "bot";
}

export function getAvatarPreset(id: unknown): AvatarPreset {
  return AVATAR_MAP.get(sanitizeAvatarId(id)) ?? AVATARS[0];
}
