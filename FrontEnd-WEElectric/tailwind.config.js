/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{vue,js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#8CC63F',
        'primary-dark': '#7ab332',
        dark: '#0a0a0a',
        surface: '#111111',
        surface2: '#1a1a1a',
        surface3: '#2a2a2a',
        'off-white': '#F5F5F5',
      },
      fontFamily: {
        heading: ['Montserrat', 'sans-serif'],
        body: ['DM Sans', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.6s ease-in-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
