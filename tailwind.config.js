/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink: {
          950: '#070b14',
          900: '#0b1120',
          850: '#0f1524',
          800: '#141c30',
          700: '#1b2540',
          600: '#243056',
        },
        solar: {
          50: '#fff8e6',
          100: '#ffefb8',
          200: '#ffe085',
          300: '#ffd166',
          400: '#ffb84d',
          500: '#ff8c42',
          600: '#ff6b35',
          700: '#e85d2c',
          800: '#c44a23',
          900: '#8f351a',
        },
        flare: {
          a: '#67e8f9',
          b: '#4ade80',
          c: '#facc15',
          m: '#fb923c',
          x: '#ef4444',
        },
        risk: {
          normal: '#22c55e',
          watch: '#eab308',
          warning: '#f97316',
          critical: '#ef4444',
        },
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.4s ease-out both',
        'scale-in': 'scale-in 0.25s ease-out both',
      },
    },
  },
  plugins: [],
};
