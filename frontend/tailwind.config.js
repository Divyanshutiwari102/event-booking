/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        evt: {
          bg: '#0f172a',          // slate-900 — page background
          surface: '#ffffff',     // cards / sheets
          border: '#334155',      // slate-700 — borders on dark pages
          text: '#f8fafc',        // slate-50 — headings
          secondary: '#94a3b8',   // slate-400 — body text
          muted: '#64748b',       // slate-500 — auxiliary text
          primary: '#2563eb',     // blue-600 — brand buttons / links
          'primary-hover': '#1d4ed8', // blue-700 — hovered brand buttons
        },
        seats: {
          plenty: '#16a34a',   // green-600 — more than 20 seats left
          low: '#d97706',      // orange-600 — 1 to 20 seats left
          'sold-out': '#dc2626', // red-600 — no seats left
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'monospace'],
      },
      borderRadius: {
        card: '0.75rem',  // cards / sheets
        pill: '9999px',   // badges / chips
      },
      boxShadow: {
        card:
          '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
};
