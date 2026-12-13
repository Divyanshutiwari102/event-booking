/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        evt: {
          bg: '#0F131D',        // dark-background / page background
          surface: '#171B26',   // dark-surface-container-low (cards / sheets)
          input: '#1C1F2A',     // dark-surface-container (form inputs)
          raised: '#262A35',    // dark-surface-container-high
          border: '#4A4455',    // dark-outline-variant
          text: '#DFE2F1',      // dark-on-surface
          secondary: '#CCC3D8', // dark-on-surface-variant
          muted: '#958DA1',     // dark-outline (auxiliary text)
          accent: '#D2BBFF',    // dark-primary
          primary: '#7C3AED',   // dark-primary-container (gradient start)
          'primary-end': '#2563EB', // electric-blue (gradient end)
          'primary-hover': '#5B21B6',
          success: '#10B981',
          'success-bg': '#064E3B',   // dark-success-container
          'success-text': '#A7F3D0', // dark-on-success-container
          warning: '#F59E0B',
          error: '#FFB4AB',   // dark-error
          'error-bg': '#93000A',   // dark-error-container
          'error-text': '#FFDAD6', // dark-on-error-container
        },
        seats: {
          plenty: '#10B981', // green — more than 20 seats left
          low: '#F59E0B',    // orange — 1 to 20 seats left
          'sold-out': '#EF4444', // red — no seats left
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Inter"', 'sans-serif'],
        headline: ['"Inter"', 'sans-serif'],
        title: ['"Inter"', 'sans-serif'],
        label: ['"Inter"', 'sans-serif'],
        mono: ['"Spline Sans Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        'display-lg': ['56px', { lineHeight: '62px', letterSpacing: '-1.4px', fontWeight: '700' }],
        'display-lg-mobile': ['32px', { lineHeight: '38px', letterSpacing: '-0.6px', fontWeight: '700' }],
        'display-md': ['40px', { lineHeight: '46px', letterSpacing: '-0.9px', fontWeight: '700' }],
        'display-md-mobile': ['28px', { lineHeight: '34px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'headline-lg': ['32px', { lineHeight: '40px', letterSpacing: '-0.5px', fontWeight: '600' }],
        'headline-md': ['24px', { lineHeight: '32px', letterSpacing: '-0.3px', fontWeight: '600' }],
        'title-lg': ['20px', { lineHeight: '28px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '24px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'body-lg': ['16px', { lineHeight: '24px', letterSpacing: '0px', fontWeight: '400' }],
        'body-md': ['14px', { lineHeight: '22px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '18px', letterSpacing: '0.1px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0.1px', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '600' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.4px', fontWeight: '600' }],
        'mono-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '500' }],
        'mono-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '500' }],
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '10px', // cards / sheets
        md: '12px',
        lg: '16px',
        xl: '24px',
        full: '9999px',  // badges / chips
        card: '10px',
        pill: '9999px',
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        section: '48px',
        'section-lg': '72px',
        'page-margin': '24px',
      },
      transitionDuration: {
        'state-change': '150ms',
        'surface-enter': '250ms',
        'surface-exit': '150ms',
        'card-hover': '200ms',
      },
      transitionDelay: {
        'state-change': '0ms',
        'surface-enter': '0ms',
        'surface-exit': '0ms',
        'card-hover': '0ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)',
        'card-hover': 'cubic-bezier(0.2, 0, 0, 1)',
      },
      boxShadow: {
        card:
          '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
};
