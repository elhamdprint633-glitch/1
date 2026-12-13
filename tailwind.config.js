/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    extend: {
      fontFamily: { sans: ['Tajawal', 'Cairo', 'Segoe UI', 'sans-serif'] },
      colors: { brand: { 50: '#eef8f6', 500: '#138a78', 600: '#0d7566', 700: '#0a5e53' } },
    },
  },
  plugins: [],
};
