/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Dehradun at blue hour or on a clear morning. Yellow is only for real things: number plates and autos.
      colors: {
        // These change with day and night: see index.css
        ...Object.fromEntries(['page', 'panel', 'mist', 'line', 'fg', 'muted', 'accent', 'tint'].map(name => [name, `rgb(var(--${name}) / <alpha-value>)`])),
        body: { DEFAULT: '#0f7a4d', dark: '#0b5d3b' },
        btn: { DEFAULT: 'rgb(var(--btn) / <alpha-value>)', ink: 'rgb(var(--btn-ink) / <alpha-value>)', hover: 'rgb(var(--btn-hover) / <alpha-value>)' },
        plate: '#ffc60a',
        ink: '#07111f', // text on a plate
        danger: { DEFAULT: 'rgb(var(--danger) / <alpha-value>)', soft: 'rgb(var(--danger-soft) / <alpha-value>)' },
      },
      fontFamily: {
        sans: ['"Overpass Variable"', '"Anek Devanagari Variable"', 'system-ui', 'sans-serif'],
        display: ['"Rozha One"', '"Anek Devanagari Variable"', 'serif'],
      },
    },
  },
  plugins: [],
}
