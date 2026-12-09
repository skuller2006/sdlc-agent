/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#effcf7',
          100: '#d7f7e9',
          200: '#adebd6',
          300: '#79d8bc',
          400: '#53c7a5',
          500: '#36b38e',
          600: '#248e70',
          700: '#20725c',
          800: '#205b4c',
          900: '#1c4b40',
          950: '#102e27',
        },
        surface: {
          50: '#f4f5ef',
          100: '#e5e9e4',
          200: '#cdd5d0',
          300: '#b2beb7',
          400: '#92a199',
          500: '#74847b',
          600: '#56665e',
          700: '#35453d',
          800: '#24332c',
          900: '#19271f',
          950: '#101b15',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
