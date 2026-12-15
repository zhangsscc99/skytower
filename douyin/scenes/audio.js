// Reuse at most one player per bundled clip. Audio is optional on older hosts.
export function createAudio() {
  const players = new Map()
  let interrupted = false, musicWanted = false

  function play(name) {
    if (interrupted || typeof dy.createInnerAudioContext !== 'function') return
    try {
      let player = players.get(name)
      if (!player) {
        player = dy.createInnerAudioContext()
        player.loop = name === 'music'
        player.src = 'audio/' + name + '.mp3'
        players.set(name, player)
      } else if (name !== 'music') player.seek(0)
      player.play()
    } catch {}
  }

  function pause() {
    for (const player of players.values()) {
      try { player.pause() } catch {}
    }
  }

  function music(enabled) {
    if (musicWanted === enabled) return
    musicWanted = enabled
    if (enabled) play('music')
    else {
      try { players.get('music')?.pause() } catch {}
    }
  }

  if (typeof dy.onAudioInterruptionBegin === 'function' && typeof dy.onAudioInterruptionEnd === 'function') {
    dy.onAudioInterruptionBegin(() => { interrupted = true; pause() })
    dy.onAudioInterruptionEnd(() => {
      interrupted = false
      if (musicWanted) play('music')
    })
  }

  return {
    play, music,
    pause() { musicWanted = false; pause() }
  }
}
