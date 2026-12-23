import autoBody from '../assets/auto-body.webp'
import autoWheels from '../assets/auto-wheels.webp'
import carBody from '../assets/car-body.webp'
import carWheels from '../assets/car-wheels.webp'
import motoBody from '../assets/moto-body.webp'
import motoWheels from '../assets/moto-wheels.webp'
import riderBody from '../assets/rider-body.webp'
import riderWheels from '../assets/rider-wheels.webp'
import sizes from '../data/vehicles.json'
import { CARDS } from '../utils/pictures'

const PICTURES = { auto: [autoBody, autoWheels], car: [carBody, carWheels], moto: [motoBody, motoWheels], rider: [riderBody, riderWheels] }

// Small picture in front of the hills, for choices and lists
export const VehicleTile = ({ type, className = '' }) => <span className={`tile block ${className}`}><img src={CARDS[type]} alt='' /></span>

// A vehicle from tools/vehicles, rendered from a 3D model, so visitors only load two pictures.
// The wheels are eight frames: they roll by themselves, or stand at `frame`.
// `lit`: headlamp on, with street lamps gliding over the paint.
const VehicleArt = ({ type = 'auto', className = '', lit = false, frame }) => {
  const [body, wheels] = PICTURES[type]
  const { width, height, wheelTop, wheelHeight, lampX, lampY, flare } = sizes[type]
  const still = frame !== undefined
  return (
    <div className={`vehicle ${className}`} style={{ aspectRatio: `${width} / ${height}`, '--lamp-x': `${lampX}%`, '--lamp-y': `${lampY}%`, '--flare': `${flare}%` }}>
      <div className='vehicle-shadow' />
      {lit && <div className='vehicle-beam' />}
      <div className={`vehicle-body ${still ? '[animation:none]' : ''}`}>
        <img src={body} alt='' width={width} height={height} className='block h-auto w-full' />
        {lit && <div className='vehicle-sheen' style={{ maskImage: `url(${body})`, WebkitMaskImage: `url(${body})` }} />}
      </div>
      <div className='vehicle-wheels' style={{
        top: `${wheelTop}%`, height: `${wheelHeight}%`, backgroundImage: `url(${wheels})`,
        ...(still && { animation: 'none', backgroundPositionY: `${(((frame % 8) + 8) % 8) / 7 * 100}%` }),
      }} />
      {lit && <div className='vehicle-flare' />}
    </div>
  )
}

export default VehicleArt
