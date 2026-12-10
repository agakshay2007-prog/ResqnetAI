/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      colors: {
        navy: {
          950: '#070B14',
          900: '#0B1120',
          800: '#11192C',
          700: '#1B253B'
        }
      }
    }
  },
  plugins: []
};
