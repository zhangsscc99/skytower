// SDK rectangles and gesture distances use logical (CSS) pixels. R4 draws at 390 × 844.
export function layout(width, height, snapshot) {
  const area = snapshot?.safeArea ?? { left: 0, top: 0, right: width, bottom: height }
  const avoid = snapshot?.avoidAreas ?? []
  const cx = width / 2
  let top = area.top, bottom = area.bottom
  let pad = Math.max(area.left, width - area.right)
  for (const r of avoid) {
    if (r.bottom <= top || r.top >= bottom) continue
    if (r.left <= cx && r.right >= cx) {
      if (r.top + r.bottom < height) top = Math.max(top, r.bottom)
      else bottom = Math.min(bottom, r.top)
    } else {
      pad = Math.max(pad, Math.min(r.right, width - r.left))
    }
  }
  const span = Math.max(1, width - 2 * pad)
  const room = Math.max(1, bottom - top)
  const scale = Math.min(span / 390, room / 400, height / 844)
  const panelScale = Math.min(scale * 390 / 310, width / 390, height / 844, room / 370)
  // Each transform keeps the same x origin. Only the HUD and dialog move.
  const band = (s, y) => ({ s, x: cx - 195 * s, y })
  const header = band(scale, top)
  const footer = band(scale, bottom - 844 * scale)
  const panel = band(panelScale, (top + bottom) / 2 - 422 * panelScale)
  const buttonWidth = Math.min(238, span - 8)
  const cta = { x: cx - buttonWidth / 2, y: bottom - 96 - Math.min(66, room * .07),
    w: buttonWidth, h: 96 }
  const title = { x: cx, y: top + room * .175, scale: Math.min((span - 6) / 336, room / 520, 1.25) }
  function allowed(p) {
    return p && p.x >= area.left && p.x < area.right && p.y >= top && p.y < bottom &&
      !avoid.some(r => p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom)
  }
  return { width, height, header, footer, panel, cta, title, allowed }
}

export function inside(p, x, y, w, h, band) {
  if (!p) return false
  const u = band ? (p.x - band.x) / band.s : p.x
  const v = band ? (p.y - band.y) / band.s : p.y
  return u >= x && u <= x + w && v >= y && v <= y + h
}
