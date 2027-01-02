/* The JP landing owns the only scroll bar and all campaign dialogs. */
'use strict'
const frameHost = window.frameElement
if (!frameHost || frameHost.id !== 'journey-frame') location.replace('../')
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
let ambience = false, lastButton, lastStory
let unit = innerHeight * .82, lastAudio, previous = 0, inDay = false
let suspended = false, pausedAt = 0
// Only finish an interrupted dissolve. Do not snap the clock, the cover
// gallery, a held gesture, or the native sections below the presentation.
let lastShot = 0, settleAt = 0, direction = 1
function settle(p, now) {
  if (reduced) return
  if (p !== lastShot) {
    direction = Math.sign(p - lastShot)
    lastShot = p
    settleAt = now + 670
    return
  }
  if (!settleAt || now < settleAt || document.querySelector(':active') || parent.document.querySelector(':active')) return
  settleAt = 0
  if (p > .32 && p < .86) go(direction > 0 ? 1 : 0)
  else if (p > 2.2 && p < 2.69) go(direction > 0 ? 3 : 2)
  else if (p > 6.22 && p < 6.78) go(direction > 0 ? 7 : 6)
  else if (p > 7.835 && p < 7.967) go(direction > 0 ? 8 : 7.8)
}
addEventListener('resize', () => { unit = innerHeight * .82 })
function go(n) {
  if (n === 3) dayFilm.load()
  parent.scrollTo({top:distanceAt(n)*unit,behavior:reduced?'instant':'smooth'})
}
function notify(name) { frameHost?.dispatchEvent(new Event('journey-' + name)) }
// The 3D scene is not needed for booking. If this second load fails,
// let the visitor continue at the original feature section, without a dead scroll area.
function startDay(frame) {
  let done = false
  const deadline = setTimeout(fail, 45000)
  function fail() {
    if (done) return
    done = true
    clearTimeout(deadline)
    notify('error')
  }
  try {
    frame.addEventListener('error', fail, {once:true})
    frame.addEventListener('load', () => {
      const world = frame.contentDocument?.getElementById('world')
      if (!world) return fail()
      const observer = new MutationObserver(check)
      function check() {
        if (!world.dataset.actor) return
        if (world.dataset.actor === 'failed') {
          observer.disconnect()
          if (done) notify('error')
          else fail()
          return
        }
        clearTimeout(deadline)
        done = true
        setAmbience(ambience)
      }
      observer.observe(world, {attributes:true, attributeFilter:['data-actor']})
      check()
    }, {once:true})
    frame.src = 'day.html?v=20270101-5'
  } catch { fail() }
}
function dayButton() { return $('dayPlayer').contentDocument?.getElementById('sound') }
function getSound() {
  return window.moonShow?.soundState() ?? null
}
function setAmbience(on) {
  ambience = on
  const button = inDay && dayButton()
  if (button && (button.getAttribute('aria-pressed') === 'true') !== on) button.click()
  lastButton = button
}
function cancel() {
  settleAt = 0
  dispatchEvent(new Event('lk-navigate'))
  $('dayPlayer').contentWindow?.pauseJourney?.()
}
function stop() {
  cancel()
  setAmbience(false)
  dayFilm.active = false
  $('dayPlayer').contentWindow?.stopJourney?.()
  window.moonShow?.stop()
}
function suspend(value) {
  if (suspended === value) return
  suspended = value
  window.moonShow.suspend?.(value)
  if (!value) {
    window.jewels?.resume?.(performance.now()-pausedAt)
    return
  }
  // Pause the camera rather than cancelling its destination. Otherwise
  // closing registration halfway through the prism leaves both panels inert.
  pausedAt = performance.now()
  $('dayPlayer').contentWindow?.pauseJourney?.()
  if (parent.document.body.classList.contains('in-journey')) {
    parent.scrollTo({top:parent.scrollY,behavior:'instant'})
  }
  setAmbience(false)
  notify('sound')
}
function galleryKey(key) {
  if (suspended || $('stories').hidden || $('stories').inert) return false
  return !dispatchEvent(new KeyboardEvent('keydown',{key,cancelable:true}))
}
function toggleSound() {
  if (!suspended) window.moonShow?.toggleSound()
}
function register(event) {
  if (!event.target.closest('a[href="#preregister"]')) return
  event.preventDefault()
  stop()
  parent.document.querySelector('#hero .register-link').click()
}
document.addEventListener('click', register)
addEventListener('pagehide', stop)
let parked = false
function tick(now) {
  requestAnimationFrame(tick)
  if (suspended) return
  const p = Math.min(11,Math.max(0,beatAt(parent.scrollY / unit)))
  if (now-previous < (p<.25 || p>2.8 && p<6.2 ? 32 : 13)) return
  previous = now
  if (parked && p === 0) return
  parked = p === 0
  if (!parent.document.body.classList.contains('in-journey') && p > 10.9) return
  settle(p,now)
  jewels.draw(p,now)
  dayFilm.show(p,now)
  inDay = p>=2.46 && p<=6.54
  // The nested day player may finish booting after a direct navigation.
  if ((inDay && dayButton()) !== lastButton) setAmbience(ambience)
  jewels.drawStories(p,now)
  const story = $('stories').dataset.story
  if (story !== lastStory) {
    if (lastStory != null && !$('stories').inert) notify('page')
    lastStory = story
  }
  $('stage').inert = p<.49 || p>=2.46
  moonShow.draw(p,now)
  const popup = $('dayPlayer').contentDocument?.getElementById('mail')?.open
  frameHost.toggleAttribute('covered', !!popup || $('dusk').classList.contains('dx-large'))
  frameHost.toggleAttribute('locked', !!popup)
  const audio = getSound()
  if (audio !== lastAudio) { lastAudio = audio; notify('sound') }
}
if (frameHost) {
  addEventListener('error', () => notify('error'), {once:true})
  addEventListener('DOMContentLoaded', async () => {
    if (!window.jewels || !window.moonShow) return notify('error')
    try {
      // Upload the atlas, compile the shader and lay out all four targets
      // under the parent cover. Only signal after a paint opportunity.
      await frameHost.soulArt.decode()
      await new Promise(requestAnimationFrame)
      jewels.draw(1, performance.now(), true)
      await new Promise(requestAnimationFrame)
      window.journeyAPI = { toggleSound, stop, cancel, getSound, setAmbience, suspend, galleryKey }
      notify('ready')
      requestAnimationFrame(tick)
    } catch { notify('error') }
  })
}
