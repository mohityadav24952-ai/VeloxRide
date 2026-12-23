// Same numbers as RATES in Backend/services/ride.service.js
export const RATES = {
  auto: { base: 30, perKm: 10, perMin: 2 },
  moto: { base: 20, perKm: 8, perMin: 1.5 },
  car: { base: 50, perKm: 15, perMin: 3 },
}
export const CITY_KMPH = 24
export const minutesFor = km => Math.round(km / CITY_KMPH * 60)
export const fareFor = (type, km, minutes = minutesFor(km)) => Math.round(RATES[type].base + km * RATES[type].perKm + minutes * RATES[type].perMin)
