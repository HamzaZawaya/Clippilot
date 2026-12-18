/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#10130e',
        panel: '#1a1e16',
        line: '#31382b',
        mist: '#9aa892',
        paper: '#f4f1e6',
        lime: '#dff25a',
        coral: '#ff5c38',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Outfit', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        lift: '0 24px 60px rgba(0, 0, 0, 0.35)',
      },
    },
  },
  plugins: [],
};
