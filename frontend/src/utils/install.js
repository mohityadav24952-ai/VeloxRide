// The browser offers the installation once, early. Keep it for the Profile page.
let offer = null
const listeners = new Set()
const tell = () => listeners.forEach(run => run())

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  offer = e
  tell()
})
window.addEventListener('appinstalled', () => {
  offer = null
  tell()
})

export const onInstallChange = run => {
  listeners.add(run)
  return () => listeners.delete(run)
}
export const canInstall = () => Boolean(offer)
export const install = async () => {
  await offer.prompt()
  offer = null
  tell()
}
