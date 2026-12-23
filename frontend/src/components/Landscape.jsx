// Scattered, but the same on every visit
const noise = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
const STARS = Array.from({ length: 90 }, (_, i) => [noise(i + 1) * 100, noise(i + 200) * 62, 0.2 + noise(i + 400) * 0.6, 0.6 + noise(i + 600) * 0.7])

// Sky and mountains, day and night: the colours and pictures are in index.css.
// The pictures come from tools/landscape. The land in front starts at the bottom edge.
const Landscape = ({ className = '' }) => (
  <div className={`landscape ${className}`} aria-hidden='true'>
    <svg className='stars absolute inset-0 h-full w-full'>
      {STARS.map(([x, y, light, size]) => <circle key={x} cx={`${x}%`} cy={`${y}%`} r={size} fill='#fff' opacity={light} />)}
    </svg>
    <div className='landscape-disc' />
    <div className='landscape-clouds' />
    <div className='landscape-hills' />
  </div>
)

export default Landscape
