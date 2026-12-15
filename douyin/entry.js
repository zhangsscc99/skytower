// The bridge also runs in a plain browser, where it reports a null scene.
export function resolveEntry(scene, url) {
  if (!scene && url) {
    const query = new URLSearchParams(url.search)
    const floor = query.get('floor')
    if (query.get('scene') === 'detail' || url.hash === '#detail' || floor !== null) {
      return { scene: 'detail', preview: true, floor: floor ?? 0 }
    }
  }
  return { scene: scene || 'feed', preview: false, floor: 0 }
}
