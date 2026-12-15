// SDK screen coordinates are logical pixels in the full content window.
// Browser pointer events use client coordinates, independent of backing DPR.
export function pointerToCanvasUV(event, view) {
  const rect = view.getBoundingClientRect?.() ?? view
  const x = event.clientX ?? event.screenX
  const y = event.clientY ?? event.screenY
  if (!(rect.width > 0 && rect.height > 0 && Number.isFinite(x) && Number.isFinite(y))) return null
  return { x: (x - (rect.left ?? 0)) / rect.width, y: (y - (rect.top ?? 0)) / rect.height }
}

export function bindInput(dispatch, preview) {
  const touch = typeof dy.onTouchStart === 'function' && typeof dy.onTouchMove === 'function' &&
    typeof dy.onTouchEnd === 'function' && typeof dy.onTouchCancel === 'function'
  if (touch) {
    function send(type, event) {
      if (preview()) return
      const point = event.changedTouches[0]
      if (!point || event.touches.length > 1 || event.changedTouches.length > 1) {
        dispatch('pointercancel', {})
        return
      }
      dispatch(type, {
        clientX: point.clientX ?? point.screenX, clientY: point.clientY ?? point.screenY,
        pointerId: point.identifier, timeStamp: event.timeStamp, button: 0, isPrimary: true
      })
    }
    dy.onTouchStart(e => send('pointerdown', e))
    dy.onTouchMove(e => send('pointermove', e))
    dy.onTouchEnd(e => send('pointerup', e))
    dy.onTouchCancel(e => send('pointercancel', e))
  }

  // Direct browser preview supports both mouse and touch via a single event stream.
  if (typeof window.addEventListener !== 'function') return
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, event => {
      if (!touch || preview()) dispatch(type, event)
    })
  }
}
