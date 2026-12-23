import { t } from '../utils/i18n'

// A seven-segment display like the one on an auto's fare meter
const SEGMENTS = {
  a: 'M5 2H25L21 6H9Z', b: 'M27 4V23L23 20V8Z', c: 'M27 27V46L23 42V30Z', d: 'M5 48H25L21 44H9Z',
  e: 'M3 27V46L7 42V30Z', f: 'M3 4V23L7 20V8Z', g: 'M5 25L9 22H21L25 25L21 28H9Z',
}
const LIT = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']

export const Digits = ({ value, places, className = '' }) => (
  <span className={`inline-flex gap-[0.12em] ${className}`}>
    <span className='sr-only'>{value}</span>
    {String(value).padStart(places, ' ').split('').map((digit, i) => (
      <svg key={i} viewBox='0 0 30 50' aria-hidden='true' className='h-[1em] w-[0.6em] -skew-x-6'>
        {Object.entries(SEGMENTS).map(([name, d]) => (
          <path key={name} d={d} className={LIT[digit.trim() && Number(digit)]?.includes(name) && digit !== ' ' ? 'fill-[#ff7466]' : 'fill-[#ff7466]/[0.08]'} />
        ))}
      </svg>
    ))}
  </span>
)

// Red digits behind dark glass, like the real thing
const FareMeter = ({ fare, km, minutes }) => (
  <div data-theme='night' className='rounded-[20px] bg-[#07060d] p-4 text-fg shadow-[inset_0_2px_16px_#000,0_1px_0_rgb(255_255_255/0.12)]'>
    <div className='flex items-end justify-between gap-3'>
      <span className='pb-1 text-3xl font-bold text-[#ff7466]' aria-hidden='true'>₹</span>
      <span className='text-[84px] leading-none drop-shadow-[0_0_14px_rgb(255_90_80/0.5)]'>
        <span className='sr-only'>{t('Fare in rupees:')} </span><Digits value={fare} places={3} />
      </span>
    </div>
    <dl className='mt-3 flex justify-between gap-4 border-t border-white/10 pt-3'>
      {[[t('Kilometres'), km], [t('Minutes'), minutes]].map(([name, value]) => (
        <div key={name} className='flex items-center gap-2.5'>
          <dt className='text-sm text-muted'>{name}</dt>
          <dd className='text-2xl leading-none'><Digits value={value} places={2} /></dd>
        </div>
      ))}
    </dl>
  </div>
)

export default FareMeter
