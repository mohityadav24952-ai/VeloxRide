let audio

// Two short tones for a new ride request. No sound file needed.
export function ringBell() {
  navigator.vibrate?.([200, 100, 200])
  try {
    audio ??= new AudioContext()
    ;[0, 0.25].forEach(delay => {
      const tone = audio.createOscillator()
      const volume = audio.createGain()
      const at = audio.currentTime + delay
      tone.frequency.value = delay ? 880 : 660
      volume.gain.setValueAtTime(0.2, at)
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.22)
      tone.connect(volume).connect(audio.destination)
      tone.start(at)
      tone.stop(at + 0.22)
    })
  } catch { /* browsers may block sound until the page is clicked */ }
}
