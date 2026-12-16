import { heroui } from '@heroui/react'

const iris = {
  50: '#f5f4ff',
  100: '#eae7ff',
  200: '#d9d4ff',
  300: '#bdb5f8',
  400: '#9f94ea',
  500: '#8275db',
  600: '#6959bd',
  700: '#57479e',
  800: '#453880',
  900: '#352b63'
}

export default heroui({
  themes: {
    light: {
      colors: {
        foreground: '#292842',
        background: '#f5f5ff',
        primary: { ...iris, DEFAULT: iris[600], foreground: '#ffffff' }
      }
    },
    dark: {
      colors: {
        foreground: '#f2f1ff',
        background: '#1c1c31',
        primary: { ...iris, DEFAULT: iris[300], foreground: '#21193e' }
      }
    }
  }
})
