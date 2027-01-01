// Six complete poses. The last two close the eyes at the resting head angle.
// Only the current look and one pending request are kept alive.
export function createPortrait(canvas, surface, onChange) {
  const size = 1360
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  let look = '', shown = '', current, next, last = -1
  function select({role, hair, outfit, color}) {
    const id = [role, hair, outfit, color].join('')
    if (id === look) return
    look = id
    if (next) {
      next.onload = next.onerror = null
      next.removeAttribute('src')
      next = null
    }
    if (id === shown) return
    const image = next = new Image()
    image.decoding = 'async'
    image.onload = async () => {
      try { await image.decode() } catch { return image.onerror?.() }
      if (next !== image) return
      if (image.naturalWidth !== 3*size || image.naturalHeight !== 2*size) return image.onerror()
      if (shown[0] === id[0]) onChange()
      next = null
      current = image
      last = -1
      surface.dataset.rendered = shown = id
    }
    image.onerror = () => {
      if (next !== image) return
      next = current = null
      surface.dataset.rendered = shown = ''
      // The original character illustration remains available on slow networks.
    }
    image.src = './frames/hd-' + id + '.webp'
  }
  function paint(frame, alpha) {
    ctx.globalAlpha = alpha
    ctx.drawImage(current, frame%3*size, Math.floor(frame/3)*size, size, size, 0, 0, size, size)
  }
  return {
    select, changed: false,
    retry(fit) {
      if (!next && !current) {
        look = ''
        select(fit)
      }
    },
    get pending() { return !!next },
    draw(time, reduced, role) {
      this.changed = false
      if (!current || shown[0] !== String(role)) return false
      // Hold the actual artwork between small pose changes. Never dissolve
      // across a blink: a translucent second pair of eyes looks out of focus.
      const phase = reduced ? 0 : (time + role * .63) % 4.8
      const n = 1.5*(1-Math.cos(Math.PI*phase/4.5))
      const blend = Math.min(1, Math.max(0, (n%1-.3)*2.5))
      const frame = phase >= 4.5 ? (Math.abs(phase-4.65)<.07 ? 5 : 4)
        : Math.floor(n) + Math.round(blend*8)/8
      if (last === frame) return true
      this.changed = true
      last = frame
      ctx.clearRect(0,0,size,size)
      ctx.globalCompositeOperation = frame%1 ? 'lighter' : 'source-over'
      paint(Math.floor(frame),1-frame%1)
      if (frame%1) paint(Math.ceil(frame),frame%1)
      return true
    }
  }
}
