/* The JP landing owns the only scroll bar and all campaign dialogs. */
'use strict'
const frameHost = window.frameElement
if (!frameHost || frameHost.id !== 'journey-frame') location.replace('../')
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const music = $('music')
let unit = innerHeight * .82, enabled = false, lastAudio, previous = 0, inDay = false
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
      }
      observer.observe(world, {attributes:true, attributeFilter:['data-actor']})
      check()
    }, {once:true})
    frame.src = 'day.html'
  } catch { fail() }
}
function dayButton() { return $('dayPlayer').contentDocument?.getElementById('sound') }
function getSound() {
  return inDay ? dayButton()?.getAttribute('aria-pressed') === 'true' : (window.moonShow?.soundState() ?? enabled)
}
function cancel() {
  dispatchEvent(new Event('lk-navigate'))
  $('dayPlayer').contentWindow?.pauseJourney?.()
}
function stop() {
  cancel()
  enabled = false
  music.pause()
  if (inDay && getSound()) dayButton().click()
  dayFilm.active = false
  $('dayPlayer').contentWindow?.stopJourney?.()
  window.moonShow?.stop()
}
function toggleSound() {
  if (inDay) dayButton()?.click()
  else if (window.moonShow?.soundState() != null) moonShow.toggleSound()
  else if (enabled) { music.pause(); enabled = false }
  else {
    enabled = true
    music.volume = .19
    music.play().catch(() => { enabled = false })
  }
}
function register(event) {
  if (!event.target.closest('a[href="#preregister"]')) return
  event.preventDefault()
  stop()
  parent.document.querySelector('#hero .register-link').click()
}
document.addEventListener('click', register)
addEventListener('pagehide', stop)
function tick(now) {
  requestAnimationFrame(tick)
  const p = Math.min(11,Math.max(0,beatAt(parent.scrollY / unit)))
  if (now-previous < (p<.25 || p>2.8 && p<6.2 ? 32 : 13)) return
  previous = now
  if (!parent.document.body.classList.contains('in-journey') && p > 10.9) return
  jewels.draw(p,now)
  const opacity = dayFilm.show(p,now)
  inDay = p>=2.46 && p<=6.54
  jewels.drawStories(p,now)
  $('stage').inert = p<.49 || p>=2.46
  if (enabled) music.volume = .19*(1-opacity)*Math.max(0,Math.min(1,(7.92-p)*10),Math.min(1,(p-10.66)*4))
  moonShow.draw(p,now)
  const popup = $('dayPlayer').contentDocument?.getElementById('mail')?.open
  frameHost.toggleAttribute('covered', !!popup || $('dusk').classList.contains('dx-large'))
  frameHost.toggleAttribute('locked', !!popup)
  const audio = getSound()
  if (audio !== lastAudio) { lastAudio = audio; notify('sound') }
}
if (frameHost) {
  addEventListener('error', () => notify('error'), {once:true})
  addEventListener('DOMContentLoaded', () => {
    if (!window.jewels || !window.moonShow) return notify('error')
    window.journeyAPI = { toggleSound, stop, cancel, getSound }
    notify('ready')
    requestAnimationFrame(tick)
  })
}
