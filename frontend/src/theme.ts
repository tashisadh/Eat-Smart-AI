// Dark green + mint theme
export const colors = {
  // Backgrounds
  bg: '#0B1F17',          // deep forest
  bgSecondary: '#12291F',  // card inset
  card: '#163D2D',         // primary card
  cardHover: '#1D4B38',

  // Mint / primary
  primary: '#8EE4AF',      // mint
  primaryHover: '#74D699',
  primaryDark: '#2E6B4B',
  primaryLight: '#1E5238',

  // Accents
  accent: '#C9F66B',       // lime pop (optional)
  warmth: '#E8B26B',       // warmth for nudges

  // Text
  heading: '#EAF7EF',
  body: '#BFD7C8',
  muted: '#7A9386',

  // Utility
  border: '#224D38',
  borderLight: '#2E6B4B',
  success: '#8EE4AF',
  warning: '#FFC46B',
  error: '#FF8073',

  // Score colors
  scoreGreen: '#8EE4AF',
  scoreYellow: '#FFD879',
  scoreRed: '#FF8073',
};

export const radius = {
  button: 16,
  card: 22,
  input: 14,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const font = {
  h1: { fontSize: 32, fontWeight: '700' as const, letterSpacing: -0.5 },
  h2: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.3 },
  h3: { fontSize: 20, fontWeight: '600' as const },
  bodyLg: { fontSize: 17, fontWeight: '400' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  sm: { fontSize: 13, fontWeight: '400' as const },
  label: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 1.5, textTransform: 'uppercase' as const },
};

export const scoreColor = (score: number) => {
  if (score >= 7) return colors.scoreGreen;
  if (score >= 4) return colors.scoreYellow;
  return colors.scoreRed;
};
