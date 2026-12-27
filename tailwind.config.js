/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--bg-paper)',
        card: 'var(--bg-card)',
        ink: 'var(--ink)',
        'ink-soft': 'var(--ink-soft)',
        'ink-muted': 'var(--ink-muted)',
        rule: 'var(--rule-line)',
        'rule-margin': 'var(--rule-margin)',
        accent: 'var(--accent)',
        'accent-soft': 'var(--accent-soft)',
        border: 'var(--border-soft)',
        // The cover palette. These stay the same in the evening theme.
        pine: '#12302F',
        teal: '#256C68',
        blush: '#F7D9CF',
        dawn: '#F4A79A',
        sun: '#F9D77E',
        mint: '#CBE3D8',
        coral: '#FF8A6B',
        brick: '#B5321A',
        // Robert Greene inspired muted archival index-card tints
        stock: {
          cream: 'var(--stock-cream)',
          rose: 'var(--stock-rose)',
          sage: 'var(--stock-sage)',
          sky: 'var(--stock-sky)',
          lavender: 'var(--stock-lavender)',
          amber: 'var(--stock-amber)',
        },
      },
      fontFamily: {
        // Headings and quotes
        hand: ['"Young Serif"', 'Georgia', 'serif'],
        // Everything else
        serif: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        note: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { lg: '0', xl: '0', '2xl': '0' },
      boxShadow: {
        card: 'none',
        'card-hover': '0 10px 30px -12px rgba(18, 48, 47, 0.35)',
        stack: 'none',
      },
    },
  },
  plugins: [],
};
