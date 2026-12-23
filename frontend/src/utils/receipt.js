import { VEHICLES, formatDate, formatDistance, formatDuration, fullName, rupees } from './format'
import { t } from './i18n'

const W = 1240 // A4 at 150 dpi
const H = 1754
const SANS = '"Overpass Variable", "Anek Devanagari Variable", sans-serif'
const DISPLAY = '"Rozha One", "Anek Devanagari Variable", serif'
const PAID_BY = { cash: 'Cash', upi: 'UPI', online: 'Card or netbanking' }

// Splits a text into lines that fit the width
function wrap(ctx, text, width) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim()
    if (lines.at(-1) && ctx.measureText(next).width > width) lines.push(word)
    else lines[lines.length - 1] = next
  }
  return lines
}

// Drawn on a canvas because the fonts built into PDF have neither ₹ nor Hindi
async function draw(ride) {
  await Promise.all([`400 40px ${DISPLAY}`, `400 30px ${SANS}`, `700 30px ${SANS}`].map(font => document.fonts.load(font, 'Aa₹ क')))
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const ctx = canvas.getContext('2d')
  const text = (value, x, y, { size = 30, weight = 400, color = '#07111f', font = SANS, align = 'left' } = {}) => {
    ctx.font = `${weight} ${size}px ${font}`
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
  }
  const box = (x, y, w, h, r, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fill()
  }

  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  const dusk = ctx.createLinearGradient(0, 0, W, 470)
  ;['#0c1133', '#2a2160', '#8f3f63'].forEach((color, i) => dusk.addColorStop(i / 2, color))
  ctx.fillStyle = dusk
  ctx.fillRect(0, 0, W, 470)

  text('VeloxRide', 98, 150, { size: 64, color: '#fff6ef', font: DISPLAY })
  text(t('Receipt'), W - 100, 142, { size: 40, weight: 700, color: '#f3c9c4', align: 'right' })
  text(rupees(ride.fare), 96, 345, { size: 160, color: '#fff6ef', font: DISPLAY })
  text(formatDate(ride.createdAt), 100, 410, { size: 32, color: '#fdf6e8' })

  let y = 580
  const stop = (label, address, square) => {
    if (square) box(104, y - 24, 24, 24, 4, '#07111f')
    else {
      ctx.lineWidth = 8
      ctx.strokeStyle = '#a6244e'
      ctx.beginPath()
      ctx.arc(116, y - 12, 11, 0, 7)
      ctx.stroke()
    }
    text(label, 165, y, { size: 26, color: '#6d8197' })
    ctx.font = `700 34px ${SANS}`
    for (const line of wrap(ctx, address, W - 265)) text(line, 165, y += 46, { size: 34, weight: 700 })
    y += 75
  }
  stop(t('Pickup'), ride.pickup.address)
  stop(t('Destination'), ride.destination.address, true)

  const row = (name, value, strong) => {
    ctx.fillStyle = '#d8e0ea'
    ctx.fillRect(100, y - 48, W - 200, 2)
    text(name, 100, y, { size: 30, color: strong ? '#07111f' : '#6d8197', weight: strong ? 700 : 400 })
    text(value, W - 100, y, { size: strong ? 40 : 30, weight: 700, align: 'right' })
    y += 76
  }
  y += 25
  row(t('Rider'), fullName(ride.user))
  row(t('Captain'), fullName(ride.captain))
  row(t('Vehicle'), `${VEHICLES[ride.vehicleType].kind}, ${ride.captain.vehicle.plate}`)
  row(t('Trip'), `${formatDistance(ride.distance)}, ${formatDuration(ride.duration)}`)
  if (ride.shared) row(t('Ride type'), t('Shared'))
  if (ride.discount > 0) {
    row(t('Full fare'), rupees(ride.fare + ride.discount))
    row(`${t('Promo code')} ${ride.promoCode}`, `-${rupees(ride.discount)}`)
  }
  row(t('Paid with'), t(PAID_BY[ride.paymentMethod]))
  row(t('Total paid'), rupees(ride.fare), true)

  text(`${t('Ride number')}: ${ride.id}`, 100, H - 130, { size: 24, color: '#6d8197' })
  text(t('VeloxRide is a student project. This is not a tax invoice.'), 100, H - 90, { size: 24, color: '#6d8197' })
  return canvas
}

// The smallest PDF that shows one picture on one A4 page
function toPdf(jpeg) {
  const encoder = new TextEncoder()
  const parts = []
  const offsets = []
  let size = 0
  const add = data => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data
    parts.push(bytes)
    size += bytes.length
  }
  const object = (...data) => {
    offsets.push(size)
    add(`${offsets.length} 0 obj\n`)
    data.forEach(add)
    add('\nendobj\n')
  }
  const page = 'q 595 0 0 842 0 0 cm /Receipt Do Q'

  add('%PDF-1.4\n')
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Receipt 4 0 R >> >> /Contents 5 0 R >>')
  object(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream')
  object(`<< /Length ${page.length} >>\nstream\n${page}\nendstream`)
  const table = size
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`)
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`)
  return new Blob(parts, { type: 'application/pdf' })
}

export async function createReceipt(ride) {
  const canvas = await draw(ride)
  const picture = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  return toPdf(new Uint8Array(await picture.arrayBuffer()))
}

export async function downloadReceipt(ride) {
  const url = URL.createObjectURL(await createReceipt(ride))
  Object.assign(document.createElement('a'), { href: url, download: `VeloxRide-${new Date(ride.createdAt).toLocaleDateString('en-CA')}-${ride.id.slice(0, 8)}.pdf` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
