import { Soundtrack } from './soundtrack.mjs'
import { clampDelay } from './picture.mjs'

export const webDelay = (ms) => Math.min(3000, clampDelay(ms))

// The page can describe the current video. Only begin(), called by the
// local Play on <room> button, can arm the room connection.
export class PanelPlayer {
  phase = 'loading'
  armed = false
  connected = false
  selected = false
  closed = false
  error = ''
  lastStamp = -1

  constructor(options) {
    Object.assign(this, options)
    this.delay = webDelay(this.delay)
    this.sound = { pause: () => this.send('pause') }
  }

  get ready() {
    return this.connected && this.audio?.ready
  }
  get node() {
    return this.audio?.node
  }
  open(query, bounds) {
    this.watchLoading()
    this.send('open', { query, bounds })
  }
  watchLoading() {
    clearTimeout(this.timer)
    this.timer = setTimeout(
      () => this.fail('The page took too long to load. Check your connection and try again.'),
      32000,
    )
  }
  send(action, payload = {}) {
    if (this.closed) return
    const current = this.session
    this.command(action, payload).catch((error) => {
      if (
        this.closed ||
        this.session !== current ||
        ['close', 'stop', 'layout', 'sent', 'delay'].includes(action)
      )
        return
      this.fail(error.message || 'Check the connection to the video.')
    })
  }
  show(phase) {
    if (this.closed) return
    this.phase = phase
    this.status(phase, this.error)
  }
  clear() {
    clearTimeout(this.timer)
    clearTimeout(this.weak)
    this.session = (this.session || 0) + 1
    this.armed = this.connected = false
    this.audio?.close()
    this.audio = null
    this.lastStamp = -1
  }
  fail(message) {
    if (this.closed || this.error) return
    this.error = message
    this.clear()
    this.send('stop')
    this.show('error')
  }
  adjust(value) {
    this.delay = webDelay(value)
    this.send('delay', { value: this.delay })
  }
  begin() {
    if (this.closed || this.error || this.armed || this.connected || !this.selected) return
    this.armed = true
    this.show('connecting')
    this.timer = setTimeout(
      () => this.fail('The video did not connect. Try again or choose a different video.'),
      28000,
    )
    this.send('prepare')
  }
  cancel() {
    if (this.closed) return
    this.clear()
    this.error = ''
    this.send('stop')
    this.show(this.selected ? 'selected' : 'browse')
  }
  prepare() {
    if (!this.armed || this.audio || !this.selected || this.error) return
    const current = this.session
    const a = (this.audio = new Soundtrack(this.room, this.members, this.request, (message) => {
      if (this.session === current) this.fail(message)
    }))
    a.onStatus = (ready) => {
      if (this.audio !== a || this.closed) return
      if (!ready) {
        if (this.connected) this.fail('The room disconnected. Check your speakers and try again.')
        return
      }
      if (!this.armed || this.connected) return
      this.armed = false
      this.connected = true
      clearTimeout(this.timer)
      this.show('buffering')
      this.adjust(this.delay)
      this.send('start')
    }
    a.start(null, null, (stamp) => {
      if (this.audio === a && this.connected) this.send('sent', { stamp })
    })
  }
  pcm(packet) {
    if (!this.connected || !this.node || this.error) return
    const split = packet.length - 6145
    if (split < 2 || split > 16 || packet[split] !== ':') return
    const raw = packet.slice(1, split)
    if (!/^[0-9]+$/.test(raw)) return
    const stamp = Number(raw)
    if (stamp <= 0 || stamp <= this.lastStamp) return
    let data
    try {
      data = atob(packet.slice(split + 1))
    } catch {
      return
    }
    if (data.length !== 4608) return
    this.lastStamp = stamp
    const bytes = new Uint8Array(4608)
    for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i)
    const samples = new Int16Array(bytes.buffer)
    if (!this.signal)
      for (let i = 0; i < samples.length; i++)
        if (Math.abs(samples[i]) > 2) {
          this.signal = true
          break
        }
    this.node.port.postMessage({ stamp, samples }, [bytes.buffer])
  }
  receive(value) {
    if (this.closed || typeof value !== 'string') return
    if (value[0] === 'A') {
      this.pcm(value)
      return
    }
    if (value.startsWith('frame:')) {
      this.frame = performance.now()
      return
    }
    if (value === 'loading') {
      this.clear()
      this.error = ''
      this.selected = false
      this.watchLoading()
      this.show('loading')
      return
    }
    if (value === 'prompt') {
      this.clear()
      this.selected = false
      this.error = ''
      this.show('prompt')
      return
    }
    if (value === 'hello' || value === 'consent') {
      clearTimeout(this.timer)
      if (value === 'hello') this.adjust(this.delay)
      this.show(value === 'hello' ? 'browse' : 'consent')
      return
    }
    if (value === 'protected')
      return this.fail('This protected video cannot share sound. Try another video.')
    if (value === 'unavailable')
      return this.fail('This page could not share picture or sound. Try a different video.')
    if (value === 'error')
      return this.fail('Close the player and check the Microsoft Edge WebView2 Runtime.')
    if (value === 'full' || value === 'windowed') {
      if (this.connected || value === 'windowed') this.screen(value === 'full')
      return
    }
    if (value === 'browse' || value === 'selected') {
      this.clear()
      this.selected = value === 'selected'
      this.error = ''
      this.show(value)
      return
    }
    if (value === 'prepared') return this.prepare()
    if (!this.connected) return
    if (value === 'seek') {
      this.node?.port.postMessage('seek')
      return
    }
    if (!['playing', 'paused', 'muted', 'buffering', 'stalled'].includes(value)) return
    clearTimeout(this.weak)
    this.show(value)
    if (value === 'playing') {
      this.signal = false
      this.frame = performance.now()
      const check = () => {
        if (this.closed || !this.connected || this.phase !== 'playing') return
        if (!this.signal || performance.now() - this.frame > 7200)
          this.status(
            value,
            !this.signal
              ? 'Check the video’s mute control. No audio detected yet.'
              : 'Waiting for picture. Try pausing and resuming the video.',
          )
        else this.status(value, '')
        this.weak = setTimeout(check, 4200)
      }
      this.weak = setTimeout(check, 8500)
    }
  }
  close() {
    if (this.closed) return
    this.clear()
    this.send('close')
    this.closed = true
  }
}
