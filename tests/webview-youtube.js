// Isolated native host. The default test uses a local fixture for both tracks.
window.addEventListener('DOMContentLoaded', async () => {
  if (!location.hash) return
  if (!window.liveVideoTest) {
    const original = Element.prototype.setAttribute
    Element.prototype.setAttribute = function (name, value) {
      if (name === 'src' && String(value).startsWith('https://i.ytimg.com/')) value = '/night.webp'
      return original.call(this, name, value)
    }
  }
  const pause = (ms) => new Promise((done) => setTimeout(done, ms))
  const get = (q) => document.querySelector(q)
  let opened = 0,
    pushed = 0,
    sound,
    context
  const fetchAPI = window.fetch.bind(window)
  window.fetch = (...args) => {
    if (args[0] === '/api/film.open') opened++
    if (args[0] === '/api/film.push') pushed++
    return fetchAPI(...args)
  }
  const NativeAudio = window.Audio
  window.Audio = function (...args) {
    sound = new NativeAudio(...args)
    return sound
  }
  const NativeContext = window.AudioContext
  window.AudioContext = function (...args) {
    context = new NativeContext(...args)
    return context
  }
  const errors = []
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.name)))
  window.addEventListener('error', (e) => errors.push(String(e.message)))
  const check = (ok, why) => {
    if (!ok) throw Error(why)
  }
  async function until(match, what) {
    for (let i = 0; i < 300; i++) {
      if (get('.videoError,[role=alert]')?.textContent)
        throw Error(get('.videoError,[role=alert]').textContent)
      const value = match()
      if (value) return value
      await pause(55)
    }
    throw Error(what)
  }
  try {
    const action = await until(() => get('button[title=Video]'), 'Video tab')
    action.click()
    const search = await until(() => get('.onlineSource input'), 'Search field')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(search, 'Big Buck Bunny Blender')
    search.dispatchEvent(new Event('input', { bubbles: true }))
    const submit = await until(() => get('.videoSearch .primary:enabled'), 'Search action')
    submit.click()
    const hit = await until(() => get('.ytChoice'), 'native results')
    check(!get('iframe') && !window.soyesVideoPanel, 'embedded website')
    hit.click()
    const play = await until(() => get('.videoSync .cue .primary:enabled'), 'Play on room')
    check(
      play.textContent.includes('Studio') && get('.videoSync .cue').textContent.includes('Measure'),
      'room and Measure',
    )
    const activate = async (button) => {
      button.focus()
      button.scrollIntoView({ block: 'nearest' })
      await pause(180)
      const r = button.getBoundingClientRect()
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2
      check(document.elementFromPoint(x, y)?.closest('button') === button, 'button covered')
      const delivered = await testConfirm(
        Math.round(x * devicePixelRatio),
        Math.round(y * devicePixelRatio),
      )
      if (!delivered) button.click()
    }
    await activate(play)
    await until(() => get('.moviePlay,.enableAudio'), 'confirm')
    const enabled = await until(
      () => get('.enableAudio') || get('.moviePlay')?.textContent.includes('Pause'),
      'autoplay',
    )
    if (enabled !== true) {
      check(!opened && !pushed, 'audio prompt arrived after connecting')
      await activate(enabled)
      await until(() => get('.moviePlay')?.textContent.includes('Pause'), 'audio activation')
    }
    const video = get('.videoSync video')
    const seconds = () => Number(get('.syncDial.counting .syncReadout span')?.textContent)
    const initial = await until(() => seconds() > 4 && seconds(), 'sync countdown')
    check(initial <= 5.4 && video.paused, 'delay starts before picture')
    await pause(400)
    check(seconds() < initial - 0.15, 'countdown advances')
    await until(() => video.currentTime > (window.liveVideoTest ? 0.8 : 2.6), 'moving picture')
    const elapsed = video.currentTime
    check(!get('.syncDial.counting'), 'counter left on picture')
    if (!window.liveVideoTest) {
      video.dispatchEvent(
        new KeyboardEvent('keydown', { key: '4', bubbles: true, cancelable: true }),
      )
      await until(
        () => seconds() > 4 && video.paused && Math.abs(video.currentTime - 8) < 0.15,
        'seek countdown',
      )
      await until(
        () => !get('.syncDial.counting') && !video.paused && video.currentTime > 8.4,
        'play after seek',
      )
    }
    get('.moviePlay').click()
    await until(() => get('.moviePlay').textContent.trim() === 'Play', 'Pause')
    video.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true, cancelable: true }))
    await until(
      () => !video.seeking && Math.abs(video.currentTime - video.duration * 0.5) < 0.12,
      'halfway seek',
    )
    get('.fullButton').click()
    await until(() => get('.fullButton[aria-pressed=true]'), 'fullscreen')
    await pause(450)
    const place = await testPlacement()
    check(!place.border && place.filled && video.videoWidth, 'fullscreen picture')
    video.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
    await until(() => get('.fullButton[aria-pressed=false]'), 'window restore')
    const delay = get('.syncAdjust input')
    check(delay.max === '7000', 'delay bound')
    get('.syncAdjust .btn').click()
    await until(() => get('.cue h2')?.textContent === 'Measure speaker delay', 'Measure')
    get('.videoSync button[aria-label="Close video"]').click()
    await until(() => !get('.videoSync') && get('.ytChoice'), 'return to results')
    check(!errors.length, 'UI error')
    check(opened === 1 && pushed > 5, 'missing audio')
    testDone(JSON.stringify({ ok: true, initial, elapsed, pushed, activation: enabled !== true }))
  } catch (e) {
    const media = (el) =>
      el && [el.currentTime, el.readyState, el.paused, el.seeking, el.error?.code]
    testDone(
      JSON.stringify({
        ok: false,
        error: e.message,
        errors,
        status: get('.filmStatus')?.textContent,
        control: get('.moviePlay')?.textContent,
        opened,
        pushed,
        context: context?.state,
        video: media(get('.videoSync video')),
        sound: media(sound),
      }),
    )
  }
})
