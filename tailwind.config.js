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
        serif: ['"EB Garamond"', '"Newsreader"', 'Georgia', 'serif'],
        hand: ['"Caveat"', '"Patrick Hand"', 'cursive'],
        note: ['"Patrick Hand"', '"Caveat"', 'cursive'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 6px rgba(43, 41, 38, 0.05), 0 12px 28px -12px rgba(43, 41, 38, 0.14)',
        'card-hover': '0 4px 12px rgba(43, 41, 38, 0.07), 0 20px 38px -14px rgba(43, 41, 38, 0.2)',
        stack: '0 2px 0 var(--bg-card), 0 3px 0 var(--border-soft), 0 5px 0 rgba(105,89,71,0.06), 0 10px 20px -10px rgba(43,41,38,0.18)',
      },
    },
  },
  plugins: [],
};
