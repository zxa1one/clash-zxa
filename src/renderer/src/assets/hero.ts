import { heroui } from '@heroui/react'

// 绿色主色（替代原来的蓝色）。深色主题用更亮的绿，浅色主题用稍深的绿。
const greenScale = {
  50: '#f0fdf4',
  100: '#dcfce7',
  200: '#bbf7d0',
  300: '#86efac',
  400: '#4ade80',
  500: '#22c55e',
  600: '#16a34a',
  700: '#15803d',
  800: '#166534',
  900: '#14532d'
}

export default heroui({
  themes: {
    light: {
      colors: {
        primary: { ...greenScale, DEFAULT: '#16a34a', foreground: '#ffffff' }
      }
    },
    dark: {
      colors: {
        primary: { ...greenScale, DEFAULT: '#22c55e', foreground: '#05240f' }
      }
    }
  }
})
