/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        dairy: {
          50: '#f2f9f5',
          100: '#dff2e6',
          200: '#c0e4cf',
          500: '#2e8b57',
          600: '#217044',
          700: '#1a5836',
          800: '#16462c',
        },
        ghee: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          500: '#d97706',
          600: '#b45309',
        },
      },
    },
  },
  plugins: [],
};
