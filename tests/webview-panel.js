// Included only by the desktop integration test, with a simulated receiver.
window.panelErrors = []
window.addEventListener('error', (e) =>
  window.panelErrors.push(String(e.error?.stack || e.message).slice(0, 310)),
)
window.addEventListener('unhandledrejection', (e) =>
  window.panelErrors.push(String(e.reason).slice(0, 110)),
)
window.addEventListener('DOMContentLoaded', async () => {
  if (!location.hash) return
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  const get = (s) => document.querySelector(s)
  const history = []
  const assert = (v, reason) => {
    if (!v) throw Error(reason)
  }
  const button = (label) =>
    [...document.querySelectorAll('button')].find(
      (b) => !b.disabled && b.textContent.trim() === label,
    )
  async function until(check, why, timeout = 9000) {
    const end = Date.now() + timeout
    while (Date.now() < end) {
      const v = await check()
      if (v) return v
      await wait(80)
    }
    throw Error(why)
  }
  async function probe(action = '') {
    window.panelInfo = null
    if (!(await inspectPanel(action))) return null
    return await until(() => window.panelInfo, 'No native response', 2000)
  }
  const snapshot = async () => {
    const info = await probe()
    history.push(info)
    return info?.result
  }
  try {
    let bad = false
    try {
      await soyesVideoPanel('wrong', {
        id: crypto.randomUUID(),
        action: 'open',
        query: 'https://www.youtube.com/',
      })
    } catch {
      bad = true
    }
    assert(bad, 'Rejected invalid token')
    ;(await until(() => get('button[title=Video]'), 'No Video page')).click()
    const field = await until(() => get('.onlineSource input'), 'No YouTube search')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
      field,
      window.testSearch ? 'Big Buck Bunny Blender Foundation' : 'https://youtu.be/aqz-KE-bpKQ',
    )
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await wait(220)
    ;(await until(() => button('Watch in SoYes'), 'No Watch button')).click()
    await until(() => get('.panelDialog'), 'No video surface')
    if (window.testPublic) {
      await wait(3900)
      await probe('decline')
      await wait(2600)
    }
    if (window.testSearch)
      await until(
        async () => (await probe('search'))?.result?.chosen,
        'Public search result missing',
        18000,
      )
    await until(() => get('.panelConnect'), 'No room button', 26000)
    const before = await snapshot()
    assert(before.onScreen && before.own === 'undefined' && !before.blocked, 'No independent page')
    assert((await panelOutput()).open === 0, 'Room changed without confirmation')
    // Compare each synthetic chime entering the real encoder with the time
    // its corresponding frame reached the display canvas in the other view.
    const heard = []
    if (!testPublic) {
      const receive = window.soyesRoomVideo
      const command = window.soyesVideoPanel
      const cues = new Map()
      let last = -Infinity
      window.soyesRoomVideo = (id, data) => {
        if (data.startsWith('A') && heard.length < 3) {
          const [header, b64] = data.split(':')
          const stamp = +header.slice(1)
          if (stamp - last > 1e6) {
            const a = new Int16Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)
            const i = a.findIndex((n) => Math.abs(n) > 750)
            if (i >= 0) {
              last = stamp
              cues.set(stamp, (Math.floor(i / 2) * 1000) / 44100)
            }
          }
        }
        receive(id, data)
      }
      window.soyesVideoPanel = (token, q) => {
        if (q.action === 'sent' && cues.has(q.stamp)) {
          heard.push(Math.round(performance.timeOrigin + performance.now() + cues.get(q.stamp)))
          cues.delete(q.stamp)
        }
        return command(token, q)
      }
    }
    get('.panelConnect').click()
    await until(() => get('.panelPlay'), 'No room connection', 12000)
    const setDelay = (ms) => {
      const field = get('.panelOffset input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
        field,
        String(ms),
      )
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    if (testDelay !== 1800) setDelay(testDelay)
    await wait(3900)
    const first = await snapshot()
    await wait(1750)
    const second = await snapshot()
    history.push(await panelOutput())
    assert(
      second.canvas > 0 && second.time > first.time + 0.4 && second.onScreen && !second.blocked,
      'Picture stalled',
    )
    assert((await panelOutput()).bytes > 65000, 'No audio')
    assert(second.onTop, 'Delayed picture below the original')
    if (!testPublic)
      assert(
        first.drawn.lit > 8 && second.drawn.lit > 8 && first.drawn.hash !== second.drawn.hash,
        'No moving pixels in fixture',
      )
    const previous = await testPlacement()
    history.push(await probe('full'))
    await until(() => get('.panelFull'), 'No full screen')
    await wait(1050)
    const big = await snapshot()
    await wait(testDelay === 3000 ? 1600 : 720)
    const more = await snapshot()
    const placement = await testPlacement()
    history.push(placement)
    // An occluded parent may not repaint until the child is restored. Match the
    // actual child surface to the host's physical client area, including DPI.
    const fills = big.size.every((x, i) => Math.abs(x * big.dpi - placement.client[i]) < 2)
    assert(
      placement.filled && !placement.border && big.full && big.onTop && big.onScreen && fills,
      'Fullscreen picture misplaced',
    )
    assert(more.time > big.time + 0.2 && more.onTop, 'Frozen after expanding')
    if (!testPublic)
      assert(
        big.drawn.lit > 8 && big.drawn.hash !== more.drawn.hash,
        'No moving full-screen pixels',
      )
    if (!testPublic) {
      const offsets = more.crossings.map((v, i) => v - heard[i])
      history.push({ offsets })
      assert(
        offsets.length >= 2 && offsets.every((ms) => Math.abs(ms - testDelay) < 240),
        'Picture not tracking the soundtrack',
      )
    }
    await probe('exit')
    await until(() => !get('.panelFull'), 'Did not return from full screen')
    await wait(600)
    const restoredPlacement = await testPlacement()
    assert(
      restoredPlacement.border && restoredPlacement.zoom === previous.zoom,
      'Lost previous window',
    )
    assert((await snapshot()).onTop, 'Delayed picture lost on exit')
    if (testDelay !== 1800) {
      setDelay(1800)
      await until(() => get('.panelOffset output')?.textContent === '1.80 s', 'Offset not reset')
    }
    get('[aria-label="Picture 50 ms later"]').click()
    await until(() => get('.panelOffset output')?.textContent === '1.85 s', 'Offset not applied')
    get('.panelPlay').click()
    await until(() => get('[aria-label="Play video"]'), 'Pause unavailable')
    const paused = await snapshot()
    assert(paused.paused, 'Failed to pause')
    get('[aria-label="Forward 10 seconds"]').click()
    await wait(750)
    const next = await snapshot()
    assert(next.time > Math.min(19.5, paused.time + 8), 'Skip failed')
    if (!testPublic)
      assert(
        next.drawn.hash !== paused.drawn.hash && next.drawn.lit > 8,
        'Seek left the paused picture behind',
      )
    get('[aria-label="Back 10 seconds"]').click()
    await wait(700)
    ;(await until(() => button('Measure'), 'Missing calibration')).click()
    await until(() => button('Play first cue'), 'Missing test cue')
    await wait(300)
    const hidden = await probe()
    assert(hidden.native[0] === 0, 'Page covers measurement dialog')
    button('Cancel').click()
    await wait(500)
    get('.panelPlay').click()
    await wait(2100)
    const restored = await snapshot()
    assert(
      !restored.paused && restored.onScreen && restored.canvas > 0,
      'Failed to restore picture',
    )
    get('[aria-label="Close YouTube"]').click()
    await until(async () => (await panelOutput()).close === 1, 'Room was not stopped')
    assert(!get('.panelDialog') && !(await inspectPanel('')), 'Left browser active')
    assert(get('.onlineSource small')?.innerText === '+1850 ms', 'Room timing missing on Video')
    assert(get('.movieOutput small')?.innerText?.includes('1800 ms'), 'Local timing overwritten')
    if (!testPublic) {
      button('Watch in SoYes').click()
      await until(() => get('.panelConnect'), 'Could not open a second panel')
      assert(
        (await panelOutput()).open === 1,
        'Reopening started a second stream without confirmation',
      )
      get('[aria-label="Close YouTube"]').click()
      await until(
        async () => !get('.panelDialog') && !(await inspectPanel('')),
        'Second panel stayed open',
      )
    }
    assert(!window.panelErrors.length, 'Unexpected browser errors')
    testDone(JSON.stringify({ ok: true, history }))
  } catch (error) {
    try {
      history.push(await panelOutput(), await probe())
    } catch {}
    testDone(
      JSON.stringify({
        ok: false,
        error: error.message,
        app: document.body.innerText.slice(0, 220),
        state: [innerWidth, innerHeight, document.visibilityState],
        errors: window.panelErrors.slice(-3),
        details: get('.panelDock')?.innerText?.slice(0, 320),
        history,
      }),
    )
  }
})
