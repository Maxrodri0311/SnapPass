/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      colors: {
        snap: {
          yellow: '#FACC15',
          amber: '#EAB308',
          cyan: '#22D3EE',
          emerald: '#34D399',
          obsidian: '#09090D',
          ivory: '#FAF9F5',
        },
        solana: {
          green: '#14F195',
          purple: '#9945FF',
          dark: '#09090D',
          panel: '#12121A',
        },
      },
    },
  },
  plugins: [],
};
