import type { Config } from 'tailwindcss'

/**
 * Cấu hình Tailwind CSS đồng bộ tông sáng sạch giống màn hình Agent Settings của RETION.
 */
const TAILWIND_CONFIG: Config = {
  content: ['./index.html', './src/**/*.{vue,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
}

export default TAILWIND_CONFIG
