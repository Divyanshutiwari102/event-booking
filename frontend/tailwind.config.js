/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        evt: {
          bg: '#0F131D',        // page background
          surface: '#171B26',   // cards / sheets
          input: '#1C1F2A',     // form inputs
          raised: '#262A35',    // raised surfaces
          border: '#2A303D',    // borders on dark pages
          text: '#DFE2F1',      // headings / primary text
          secondary: '#CCC3D8', // body text
          muted: '#8A8FA8',     // auxiliary text
          accent: '#D2BBFF',    // active links / accent highlights
          primary: '#7C3AED',   // gradient start / brand
          'primary-hover': '#5B21B6',
        },
        seats: {
          plenty: '#10B981', // green — more than 20 seats left
          low: '#F59E0B',    // orange — 1 to 20 seats left
          'sold-out': '#EF4444', // red — no seats left
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Spline Sans Mono"', 'ui-monospace', 'monospace'],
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
