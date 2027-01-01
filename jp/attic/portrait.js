// These sheets contain nine complete paintings, including the eyelid poses.
// Only the current look and one pending request are kept alive.
export function createPortrait(canvas, surface, onChange) {
  const size = 864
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
      if (image.naturalWidth !== 3*size || image.naturalHeight !== 3*size) return image.onerror()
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
    image.src = './frames/' + id + '.webp'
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
      // A short blink joins two slow, opposing passes of the breathing cycle.
      const phase = reduced ? 0 : (time + role * .63) % 4.8
      const n = phase < 4.5 ? 3*(1-Math.cos(Math.PI*phase/4.5))
        : phase < 4.63 ? 6+(phase-4.5)/.065 : Math.min(8,(4.8-phase)/.075+6)
      const frame = Math.min(8, Math.round(n*16)/16)
      if (last === frame) return true
      this.changed = true
      last = frame
      ctx.clearRect(0,0,size,size)
      ctx.globalCompositeOperation = 'lighter'
      paint(Math.floor(frame),1-frame%1)
      if (frame%1) paint(Math.ceil(frame),frame%1)
      return true
    }
  }
}
