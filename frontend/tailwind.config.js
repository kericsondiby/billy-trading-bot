/** @type {import('tailwindcss').Config} */

// Aurum Trader design tokens.
//
// Direction set by the reference dashboard the owner chose: deep indigo
// ground, floating rounded cards, saturated multi-hue gradients on every
// chart, pill-shaped controls, a violet accent for navigation and primary
// actions.
//
// Two families of colour live here and they must not be confused:
//
//   * Structure tokens (canvas, surface, line, ink, accent) are semantic and
//     swap between the light and dark themes.
//   * Chart tokens (chart-amber, chart-rose, chart-sky, chart-violet…) are
//     DECORATIVE. They're assigned per card for variety, exactly as in the
//     reference, and deliberately carry no profit/loss meaning — direction is
//     always spelled out by an explicit sign and an arrow next to the figure,
//     never by hue alone. They keep the same saturated values in both themes.
const config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // PWA (routes /app) : standard des applis de trading, jetons OKLCH définis dans src/pwa/pwa.css.
        pwa: {
          bg: 'oklch(var(--p-bg) / <alpha-value>)',
          bar: 'oklch(var(--p-bar) / <alpha-value>)',
          line: 'oklch(var(--p-line) / <alpha-value>)',
          ink: 'oklch(var(--p-ink) / <alpha-value>)',
          ink2: 'oklch(var(--p-ink-2) / <alpha-value>)',
          ink3: 'oklch(var(--p-ink-3) / <alpha-value>)',
          accent: 'oklch(var(--p-accent) / <alpha-value>)',
          link: 'oklch(var(--p-link) / <alpha-value>)',
          up: 'oklch(var(--p-up) / <alpha-value>)',
          down: 'oklch(var(--p-down) / <alpha-value>)',
          armed: 'oklch(var(--p-armed) / <alpha-value>)',
          onarmed: 'oklch(var(--p-on-armed) / <alpha-value>)',
        },
        canvas: 'hsl(var(--canvas) / <alpha-value>)',
        sidebar: 'hsl(var(--sidebar) / <alpha-value>)',
        surface: {
          DEFAULT: 'hsl(var(--surface) / <alpha-value>)',
          raised: 'hsl(var(--surface-raised) / <alpha-value>)',
          sunk: 'hsl(var(--surface-sunk) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'hsl(var(--line) / <alpha-value>)',
          strong: 'hsl(var(--line-strong) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'hsl(var(--ink) / <alpha-value>)',
          muted: 'hsl(var(--ink-muted) / <alpha-value>)',
          dim: 'hsl(var(--ink-dim) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent) / <alpha-value>)',
          fg: 'hsl(var(--accent-fg) / <alpha-value>)',
        },

        // Kept as an alias of the amber chart hue. The previous design spent
        // brass exclusively on the armed engine; the switch still reads amber,
        // and keeping the name means nothing that referenced it silently
        // resolves to no class at all — a Tailwind colour that doesn't exist
        // fails quietly, which is the worst way for a colour to fail.
        brass: 'hsl(var(--chart-amber-2) / <alpha-value>)',

        // Directional semantics, used on figures and badges only.
        bull: 'hsl(var(--bull) / <alpha-value>)',
        bear: 'hsl(var(--bear) / <alpha-value>)',
        warn: 'hsl(var(--warn) / <alpha-value>)',

        // Decorative chart palette — see the note at the top of this file.
        chart: {
          amber: 'hsl(var(--chart-amber) / <alpha-value>)',
          'amber-2': 'hsl(var(--chart-amber-2) / <alpha-value>)',
          rose: 'hsl(var(--chart-rose) / <alpha-value>)',
          'rose-2': 'hsl(var(--chart-rose-2) / <alpha-value>)',
          sky: 'hsl(var(--chart-sky) / <alpha-value>)',
          'sky-2': 'hsl(var(--chart-sky-2) / <alpha-value>)',
          violet: 'hsl(var(--chart-violet) / <alpha-value>)',
          'violet-2': 'hsl(var(--chart-violet-2) / <alpha-value>)',
          teal: 'hsl(var(--chart-teal) / <alpha-value>)',
        },
      },
      fontFamily: {
        body: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        data: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.005em' }],
      },
      letterSpacing: {
        widest: '.1em',
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '10px',
        md: '10px',
        lg: '14px',
        xl: '18px',
        '2xl': '24px',
      },
      boxShadow: {
        card: '0 1px 2px hsl(var(--shadow) / 0.04), 0 8px 24px -14px hsl(var(--shadow) / 0.18)',
        pop: '0 12px 32px -12px hsl(var(--shadow) / 0.35)',
        drawer: '0 0 48px -12px hsl(var(--shadow) / 0.5)',
        glow: '0 6px 20px -8px hsl(var(--accent) / 0.55)',
      },
      keyframes: {
        breathe: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        rise: {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        breathe: 'breathe 2.4s ease-in-out infinite',
        rise: 'rise 0.22s ease-out',
      },
      gridTemplateColumns: {
        shell: 'var(--rail-w) minmax(0, 1fr)',
      },
    },
  },
  plugins: [],
}

export default config
