// A road climbing to a peak, and the name
const Logo = ({ className = 'text-[1.7rem]' }) => (
  <span className={`inline-flex items-center gap-[0.38em] whitespace-nowrap font-display leading-none text-fg ${className}`}>
    <svg viewBox='0 0 32 32' className='h-[1.18em] w-[1.18em] shrink-0' aria-hidden='true'>
      <path d='M1.500 28 13 6.500c1.300-2.400 4.700-2.400 6 0L30.500 28Z' fill='rgb(var(--accent))' />
      <path d='M12 28c1-5.500 7.500-6 6.200-10.200-.7-2.200-3.400-2.500-2.200-6 4 3.400 7.200 4 6.600 8.200-.4 2.800-3.200 3.600-3.400 8Z' fill='rgb(var(--page))' />
    </svg>
    VeloxRide
  </span>
)

export default Logo
