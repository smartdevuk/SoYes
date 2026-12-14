// Loaded only by TestWebViewMovie in a temporary, isolated WebView2 profile.
window.testErrors = []
window.addEventListener('error', (e) =>
  testErrors.push(String(e.error?.stack || e.message).slice(0, 540)),
)
window.addEventListener('unhandledrejection', (e) =>
  testErrors.push(String(e.reason).slice(0, 220)),
)
window.addEventListener('DOMContentLoaded', async () => {
  if (!location.hash) return
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const get = (selector) => document.querySelector(selector)
  const button = (label) =>
    [...document.querySelectorAll('button')].find(
      (b) => !b.disabled && b.textContent.trim() === label,
    )
  const history = []
  // Simulate an outstanding loopback response during the first resize.
  // The isolated relay must receive intact batches after the interruption.
  let stall = false, largest = 0
  const request = window.fetch.bind(window)
  window.fetch = async (url, options) => {
    if (url !== '/api/film.push') return request(url, options)
    const size = atob(JSON.parse(options.body).audio).length
    largest = Math.max(largest, size)
    const response = await request(url, options)
    if (stall) {
      stall = false
      await wait(1450)
    }
    return response
  }
  async function until(condition, reason) {
    for (let i = 0; i < 160; i++) {
      const value = condition()
      if (value) return value
      await wait(60)
    }
    throw Error(
      reason + ' ' + (get('[role=alert]')?.textContent || get('.filmStatus')?.textContent || ''),
    )
  }
  const assert = (v, label) => {
    if (!v) throw Error(label)
  }
  async function picture(video) {
    const bounds = video.getBoundingClientRect()
    assert(
      bounds.width >= innerWidth - 4 && bounds.height >= innerHeight - 4,
      'video lost its bounds',
    )
    assert(document.elementFromPoint(innerWidth / 2, innerHeight / 2) === video, 'picture covered')
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 72
    const ctx = c.getContext('2d')
    ctx.drawImage(video, 0, 0, c.width, c.height)
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data
    let lit = 0
    for (let i = 0; i < pixels.length; i += 4)
      if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 85) lit++
    assert(lit > 20, 'empty frame')
    history.push({ time: video.currentTime, lit, width: innerWidth, height: innerHeight })
  }
  try {
    let declined = false
    try {
      await soyesMovieFullscreen('invalid', true)
    } catch {
      declined = true
    }
    assert(declined, 'untrusted fullscreen request')
    ;(await until(() => get('button[title=Video]'), 'Video missing')).click()
    ;(await until(() => button('Try the 20s clip'), 'clip missing')).click()
    ;(await until(() => button('Connect soundtrack'), 'clip could not load')).click()
    ;(await until(() => get('.moviePlay:not(:disabled)'), 'no audio')).click()
    const video = get('.videoSync video')
    await until(() => video.currentTime > 0.35, 'no playback')
    for (const startMaximized of [true, false]) {
      if (!startMaximized) {
        await testNormal()
        await wait(500)
      }
      const before = await testPlacement()
      history.push(before)
      assert(before.border && before.zoom === startMaximized, 'initial window')
      stall = startMaximized
      get('.fullButton').click()
      await until(() => get('.fullButton[aria-pressed=true]'), 'no full screen')
      await wait(550)
      const during = await testPlacement()
      history.push(during)
      assert(!during.border && during.filled, 'incorrect monitor bounds')
      const old = video.currentTime
      await until(() => video.currentTime > old + 0.25, 'frozen full screen')
      await picture(video)
      video.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      )
      await until(() => get('.fullButton[aria-pressed=false]'), 'Escape did not restore player')
      await wait(500)
      const after = await testPlacement()
      history.push(after)
      assert(
        after.zoom === before.zoom &&
          after.border &&
          JSON.stringify(after.rect) === JSON.stringify(before.rect),
        'window did not return to original placement',
      )
      await picture(video)
    }
    assert(largest > 4096 && largest <= 16384, 'soundtrack catch-up batch ' + largest)
    history.push({ largest })
    get('.moviePlay').click()
    await wait(400)
    video.dispatchEvent(new KeyboardEvent('keydown', { key: '7', bubbles: true, cancelable: true }))
    await until(
      () => !video.seeking && Math.abs(video.currentTime - 14) < 0.18,
      'paused seek wrong',
    )
    await picture(video)
    get('.fullButton').click()
    await until(() => get('.fullButton[aria-pressed=true]'), 'reentry failed')
    get('button[aria-label="Close video"]').click()
    await wait(500)
    assert((await testPlacement()).border && !get('.videoSync'), 'close did not restore frame')
    testDone(JSON.stringify({ ok: true, history }))
  } catch (error) {
    const f = get('.videoSync video')
    testDone(
      JSON.stringify({
        ok: false,
        error: error.message,
        history,
        errors: window.testErrors,
        body: document.body.innerText.slice(-635),
        status: f && {
          state: f.readyState,
          duration: f.duration,
          error: f.error?.code,
          url: f.currentSrc.slice(0, 16),
        },
        visibility: document.visibilityState,
        buttons: [...document.querySelectorAll('.videoSync button')].map((b) => [
          b.textContent,
          b.disabled,
        ]),
      }),
    )
  }
})
