/* ============================================================================
   Tribo OS — Design System Compiler & Color Theory Engine (MaterialKolor-like)
   Compartilhado entre o Tribo OS Studio e o painel de Configurações do Tribo OS.
   ============================================================================ */

export const GOOGLE_FONTS_SANS = [
  { name: 'Inter', family: "'Inter', system-ui, -apple-system, sans-serif", url: 'Inter:wght@400;500;600;700;800' },
  { name: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans', system-ui, sans-serif", url: 'Plus+Jakarta+Sans:wght@400;500;600;700;800' },
  { name: 'Outfit', family: "'Outfit', system-ui, sans-serif", url: 'Outfit:wght@400;500;600;700;800' },
  { name: 'Manrope', family: "'Manrope', system-ui, sans-serif", url: 'Manrope:wght@400;500;600;700;800' },
  { name: 'DM Sans', family: "'DM Sans', system-ui, sans-serif", url: 'DM+Sans:wght@400;500;700' },
  { name: 'Space Grotesk', family: "'Space Grotesk', system-ui, sans-serif", url: 'Space+Grotesk:wght@400;500;600;700' },
  { name: 'Roboto', family: "'Roboto', system-ui, sans-serif", url: 'Roboto:wght@400;500;700' },
  { name: 'Ubuntu', family: "'Ubuntu', system-ui, sans-serif", url: 'Ubuntu:wght@400;500;700' },
  { name: 'Poppins', family: "'Poppins', system-ui, sans-serif", url: 'Poppins:wght@400;500;600;700' },
  { name: 'Nunito', family: "'Nunito', system-ui, sans-serif", url: 'Nunito:wght@400;600;700;800' },
];

export const GOOGLE_FONTS_MONO = [
  { name: 'JetBrains Mono', family: "'JetBrains Mono', ui-monospace, monospace", url: 'JetBrains+Mono:wght@400;500;600;700' },
  { name: 'Fira Code', family: "'Fira Code', ui-monospace, monospace", url: 'Fira+Code:wght@400;500;600;700' },
  { name: 'IBM Plex Mono', family: "'IBM Plex Mono', ui-monospace, monospace", url: 'IBM+Plex+Mono:wght@400;500;600;700' },
  { name: 'Source Code Pro', family: "'Source Code Pro', ui-monospace, monospace", url: 'Source+Code+Pro:wght@400;500;600;700' },
];

export const HARMONY_MODES = [
  { id: 'tonal_spot', label: 'Material Tonal Spot (Equilibrado)', desc: 'Primária vibrante, secundária suave no mesmo matiz e terciária a +60°.' },
  { id: 'complementary', label: 'Complementar (+180°)', desc: 'Máximo contraste entre primária e destaque no lado oposto da roda cromática.' },
  { id: 'analogous', label: 'Análoga (±30°)', desc: 'Cores vizinhas na roda cromática para uma interface orgânica e serena.' },
  { id: 'triadic', label: 'Tríade (±120°)', desc: 'Três pontos equidistantes na roda cromática para alta expressividade.' },
  { id: 'split_complementary', label: 'Complementar Dividida (±150°)', desc: 'Alto contraste sem a tensão direta da complementar pura.' },
  { id: 'monochromatic', label: 'Monocromática (0°)', desc: 'Apenas variações de luminosidade e saturação do mesmo matiz.' },
];

export const SEED_PRESETS = [
  { name: 'Âmbar Tribo', hex: '#E67E22' },
  { name: 'Azul Oceano', hex: '#0284C7' },
  { name: 'Índigo Deep', hex: '#4F46E5' },
  { name: 'Esmeralda', hex: '#10B981' },
  { name: 'Violeta', hex: '#7C3AED' },
  { name: 'Rosa Rubi', hex: '#E11D48' },
  { name: 'Ciano Tech', hex: '#06B6D4' },
  { name: 'Ouro Solar', hex: '#D97706' },
  { name: 'Verde Floresta', hex: '#16A34A' },
  { name: 'Ardósia', hex: '#475569' },
];

export function hexToRgb(hex) {
  const clean = (hex || '#E67E22').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function hexToHsl(hex) {
  let { r, g, b } = hexToRgb(hex);
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const chan = [r, g, b].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

export function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

export function bestTextOn(bgHex) {
  const onWhite = contrastRatio(bgHex, '#FFFFFF');
  const onDark = contrastRatio(bgHex, '#0F172A');
  return onWhite >= onDark ? '#FFFFFF' : '#0F172A';
}

/**
 * Calcula a distância angular na roda cromática (0..180) e indica se uma cor candidata
 * é harmônica com a cor semente no modo selecionado (para habilitar/desabilitar swatches).
 */
export function isHarmoniousAccent(seedHex, candidateHex, harmonyMode) {
  const a = hexToHsl(seedHex).h;
  const b = hexToHsl(candidateHex).h;
  const diff = Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  switch (harmonyMode) {
    case 'monochromatic': return diff <= 20;
    case 'analogous': return diff <= 48;
    case 'complementary': return diff >= 145 || diff <= 25;
    case 'triadic': return (diff >= 95 && diff <= 145) || diff <= 25;
    case 'split_complementary': return (diff >= 125 && diff <= 170) || diff <= 25;
    case 'tonal_spot':
    default:
      return diff <= 80 || (diff >= 150 && diff <= 180);
  }
}

/**
 * Gera a paleta completa Dark + Light seguindo a teoria das cores (estilo MaterialKolor).
 */
export function generateDesignTokens(cfg) {
  const seedHex = cfg.seed || '#E67E22';
  const harmony = cfg.harmony || 'tonal_spot';
  const radius = Number(cfg.radius ?? 10);
  const sansName = cfg.fontSans || 'Inter';
  const monoName = cfg.fontMono || 'JetBrains Mono';
  const sansObj = GOOGLE_FONTS_SANS.find(f => f.name === sansName) || GOOGLE_FONTS_SANS[0];
  const monoObj = GOOGLE_FONTS_MONO.find(f => f.name === monoName) || GOOGLE_FONTS_MONO[0];

  const dockShape = cfg.dockShape || 'perspective';
  const dockTilt = Math.max(0, Math.min(58, Number(cfg.dockTilt ?? 28)));
  const dockThickness = Number(cfg.dockThickness ?? 8);
  const dockWidth = Number(cfg.dockWidth ?? 82);
  const dockAnim = cfg.dockAnim || 'none';
  const dockGradType = cfg.dockGradType || 'linear';
  const dockAngle = Number(cfg.dockAngle ?? 135);
  const dockC1 = cfg.dockC1 || '';
  const dockC2 = cfg.dockC2 || '';
  const dockC3 = cfg.dockC3 || '';
  const dockOpacity = Number(cfg.dockOpacity ?? 0.78);
  const dockBlur = Number(cfg.dockBlur ?? 18);
  const dockRadius = Number(cfg.dockRadius ?? 18);
  const dockBgImage = (cfg.dockBgImage || '').trim();
  const cursorStyle = cfg.cursorStyle || 'graphite';
  const cursorColor = cfg.cursorColor || seedHex;
  const cursorSize = Number(cfg.cursorSize ?? 32);
  const iconTheme = cfg.iconTheme || 'default';

  const { h, s, l } = hexToHsl(seedHex);
  const sat = Math.max(28, Math.min(92, s));
  const primaryL = Math.max(38, Math.min(58, l));
  const primary = hslToHex(h, sat, primaryL);
  const primaryDark = hslToHex(h, sat, Math.max(26, primaryL - 12));

  let secH = h, secS = Math.round(sat * 0.42), tertH = (h + 60) % 360, tertS = Math.round(sat * 0.72);
  if (harmony === 'complementary') {
    secH = (h + 180) % 360; secS = Math.round(sat * 0.65);
    tertH = (h + 210) % 360; tertS = Math.round(sat * 0.55);
  } else if (harmony === 'analogous') {
    secH = (h + 30) % 360; secS = Math.round(sat * 0.7);
    tertH = (h + 330) % 360; tertS = Math.round(sat * 0.68);
  } else if (harmony === 'triadic') {
    secH = (h + 120) % 360; secS = Math.round(sat * 0.7);
    tertH = (h + 240) % 360; tertS = Math.round(sat * 0.7);
  } else if (harmony === 'split_complementary') {
    secH = (h + 150) % 360; secS = Math.round(sat * 0.68);
    tertH = (h + 210) % 360; tertS = Math.round(sat * 0.68);
  } else if (harmony === 'monochromatic') {
    secH = h; secS = Math.round(sat * 0.35);
    tertH = h; tertS = Math.round(sat * 0.55);
  }

  const secondary = cfg.accentOverride || hslToHex(secH, secS, 46);
  const tertiary = hslToHex(tertH, tertS, 50);

  // Neutros limpos com toque ultra-sutil do matiz (evita tons amarronzados no dark)
  const neutralS = Math.min(7, Math.max(3, Math.round(sat * 0.08)));

  const dark = {
    primary,
    primaryDark,
    onPrimary: bestTextOn(primary),
    secondary,
    onSecondary: bestTextOn(secondary),
    tertiary,
    onTertiary: bestTextOn(tertiary),
    accent: tertiary,
    bg: hslToHex(h, neutralS, 8),
    surface: hslToHex(h, neutralS, 13),
    surfaceAlt: hslToHex(h, neutralS, 17),
    surfaceElevated: hslToHex(h, neutralS, 21),
    surfaceHover: hslToHex(h, neutralS, 25),
    border: hslToHex(h, neutralS, 28),
    borderSubtle: hslToHex(h, neutralS, 20),
    text: hslToHex(h, Math.min(10, neutralS), 95),
    textMuted: hslToHex(h, Math.min(12, neutralS), 68),
    textInverse: hslToHex(h, neutralS, 8),
  };

  const light = {
    primary: hslToHex(h, sat, Math.min(48, primaryL)),
    primaryDark: hslToHex(h, sat, Math.max(24, primaryL - 14)),
    onPrimary: bestTextOn(hslToHex(h, sat, Math.min(48, primaryL))),
    secondary: hslToHex(secH, secS, 42),
    onSecondary: bestTextOn(hslToHex(secH, secS, 42)),
    tertiary: hslToHex(tertH, tertS, 44),
    onTertiary: bestTextOn(hslToHex(tertH, tertS, 44)),
    accent: hslToHex(tertH, tertS, 44),
    bg: hslToHex(h, Math.min(18, neutralS + 4), 97),
    surface: '#FFFFFF',
    surfaceAlt: hslToHex(h, Math.min(16, neutralS + 2), 94),
    surfaceElevated: '#FFFFFF',
    surfaceHover: hslToHex(h, Math.min(16, neutralS + 2), 90),
    border: hslToHex(h, neutralS, 84),
    borderSubtle: hslToHex(h, neutralS, 90),
    text: hslToHex(h, neutralS, 12),
    textMuted: hslToHex(h, neutralS, 40),
    textInverse: '#FFFFFF',
  };

  const googleFontsImport = `https://fonts.googleapis.com/css2?family=${sansObj.url}&family=${monoObj.url}&display=swap`;

  const wcag = {
    darkPrimaryText: contrastRatio(dark.primary, dark.onPrimary),
    darkSurfaceText: contrastRatio(dark.surface, dark.text),
    lightPrimaryText: contrastRatio(light.primary, light.onPrimary),
    lightSurfaceText: contrastRatio(light.surface, light.text),
  };

  const finalDockC1 = dockC1 || dark.surface;
  const finalDockC2 = dockC2 || dark.surfaceElevated;
  const dockAlpha = Math.max(0.15, Math.min(1, dockOpacity));
  const rgbaHex = (hex, a) => {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  };
  const tintAlpha = dockBgImage ? Math.min(0.45, dockAlpha * 0.45) : dockAlpha;
  const stops = dockC3
    ? `${rgbaHex(finalDockC1, tintAlpha)}, ${rgbaHex(dockC3, tintAlpha)}, ${rgbaHex(finalDockC2, tintAlpha)}`
    : `${rgbaHex(finalDockC1, tintAlpha)}, ${rgbaHex(finalDockC2, tintAlpha)}`;
  const dockGrad = dockGradType === 'radial'
    ? `radial-gradient(circle at center, ${stops})`
    : dockGradType === 'conic'
      ? `conic-gradient(from ${dockAngle}deg at 50% 50%, ${stops}, ${rgbaHex(finalDockC1, tintAlpha)})`
      : `linear-gradient(${dockAngle}deg, ${stops})`;
  const dockBgCss = dockBgImage ? `${dockGrad}, url('${dockBgImage}') center/cover no-repeat` : dockGrad;

  const cssBlock = `/* === TRIBO DESIGN SYSTEM COMPILED BEGIN === */
@import url('${googleFontsImport}');

:root {
  --paje-color-primary: ${dark.primary};
  --paje-color-primary-dark: ${dark.primaryDark};
  --paje-color-on-primary: ${dark.onPrimary};
  --paje-color-secondary: ${dark.secondary};
  --paje-color-on-secondary: ${dark.onSecondary};
  --paje-color-tertiary: ${dark.tertiary};
  --paje-color-on-tertiary: ${dark.onTertiary};
  --paje-color-accent: ${dark.accent};
  --paje-color-bg: ${dark.bg};
  --paje-color-surface: ${dark.surface};
  --paje-color-surface-alt: ${dark.surfaceAlt};
  --paje-color-surface-elevated: ${dark.surfaceElevated};
  --paje-color-surface-hover: ${dark.surfaceHover};
  --paje-color-border: ${dark.border};
  --paje-color-border-subtle: ${dark.borderSubtle};
  --paje-color-text: ${dark.text};
  --paje-color-text-muted: ${dark.textMuted};
  --paje-color-text-inverse: ${dark.textInverse};
  --paje-font-sans: ${sansObj.family};
  --paje-font-mono: ${monoObj.family};
  --paje-radius-sm: ${Math.max(2, Math.round(radius * 0.5))}px;
  --paje-radius-md: ${radius}px;
  --paje-radius-lg: ${Math.round(radius * 1.4)}px;
  --paje-radius-xl: ${Math.round(radius * 1.8)}px;
  /* Dock Customizado (Perspectiva 3D + Espessura + Largura + Gradiente + Animação Interna) */
  --tribo-dock-shape: '${dockShape}';
  --tribo-dock-tilt: ${dockTilt}deg;
  --tribo-dock-thickness: ${dockThickness}px;
  --tribo-dock-width: ${dockWidth}%;
  --tribo-dock-anim: '${dockAnim}';
  --tribo-dock-angle: ${dockAngle}deg;
  --tribo-dock-c1: ${finalDockC1};
  --tribo-dock-c2: ${finalDockC2};
  --tribo-dock-opacity: ${dockAlpha};
  --tribo-dock-blur: ${dockBlur}px;
  --tribo-dock-radius: ${dockRadius}px;
  --tribo-dock-bg-image: ${dockBgImage ? `url('${dockBgImage}')` : 'none'};
  --tribo-dock-background: ${dockBgCss};
  /* Ponteiro / Mouse & Pacote de Ícones */
  --tribo-cursor-style: '${cursorStyle}';
  --tribo-cursor-color: ${cursorColor};
  --tribo-cursor-size: ${cursorSize}px;
  --tribo-icon-theme: '${iconTheme}';
}

:root[data-theme="light"] {
  --paje-color-primary: ${light.primary};
  --paje-color-primary-dark: ${light.primaryDark};
  --paje-color-on-primary: ${light.onPrimary};
  --paje-color-secondary: ${light.secondary};
  --paje-color-on-secondary: ${light.onSecondary};
  --paje-color-tertiary: ${light.tertiary};
  --paje-color-on-tertiary: ${light.onTertiary};
  --paje-color-accent: ${light.accent};
  --paje-color-bg: ${light.bg};
  --paje-color-surface: ${light.surface};
  --paje-color-surface-alt: ${light.surfaceAlt};
  --paje-color-surface-elevated: ${light.surfaceElevated};
  --paje-color-surface-hover: ${light.surfaceHover};
  --paje-color-border: ${light.border};
  --paje-color-border-subtle: ${light.borderSubtle};
  --paje-color-text: ${light.text};
  --paje-color-text-muted: ${light.textMuted};
  --paje-color-text-inverse: ${light.textInverse};
}
/* === TRIBO DESIGN SYSTEM COMPILED END === */`;

  return {
    config: {
      seed: seedHex,
      harmony,
      radius,
      fontSans: sansName,
      fontMono: monoName,
      accentOverride: cfg.accentOverride || '',
      dockShape,
      dockTilt,
      dockThickness,
      dockWidth,
      dockAnim,
      dockGradType,
      dockAngle,
      dockC1: finalDockC1,
      dockC2: finalDockC2,
      dockC3,
      dockOpacity: dockAlpha,
      dockBlur,
      dockRadius,
      dockBgImage,
      cursorStyle,
      cursorColor,
      cursorSize,
      iconTheme,
    },
    dark,
    light,
    sansObj,
    monoObj,
    googleFontsImport,
    wcag,
    cssBlock,
  };
}
