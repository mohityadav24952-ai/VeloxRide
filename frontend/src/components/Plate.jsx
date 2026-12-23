const SIZES = {
  sm: 'border-2 text-base',
  md: 'border-2 text-xl',
  lg: 'border-[3px] text-3xl',
  xl: 'border-4 text-4xl md:text-5xl',
}

// A yellow number plate, as used on every commercial vehicle in India.
// Only for real plates: the wordmark is Logo.jsx.
const Plate = ({ children, size = 'md', className = '' }) => (
  <span className={`inline-flex shrink-0 items-stretch overflow-hidden whitespace-nowrap rounded-md border-ink bg-plate font-extrabold leading-none text-ink ${SIZES[size]} ${className}`}>
    <span className='flex items-end bg-[#1d4fa3] px-[0.3em] pb-[0.35em] text-[0.4em] font-bold text-white' aria-hidden='true'>IND</span>
    <span className='px-[0.5em] pb-[0.3em] pt-[0.42em]'>{children}</span>
  </span>
)

export default Plate
