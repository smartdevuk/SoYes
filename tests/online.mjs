import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { PanelPlayer, webDelay } from '../ui/online.mjs'

function viewer(t) {
  const commands = [],
    phases = [],
    packets = [],
    fullscreen = []
  const player = new PanelPlayer({
    delay: 1800,
    command: async (action, data) => {
      commands.push([action, data])
    },
    request: () => assert.fail('An unsolicited message reached the controller'),
    status: (phase) => phases.push(phase),
    screen: (full) => fullscreen.push(full),
  })
  t.after(() => player.close())
  const connect = () => {
    player.connected = true
    player.audio = { node: { port: { postMessage: (data) => packets.push(data) } }, close() {} }
  }
  return { player, commands, phases, packets, connect, fullscreen }
}
test('YouTube retains ten millisecond steps within three seconds', (t) => {
  const { player, commands } = viewer(t)
  assert.equal(webDelay(undefined), 1800)
  assert.equal(webDelay(-600), 0)
  assert.equal(webDelay(33), 30)
  assert.equal(webDelay(2789), 2790)
  assert.equal(webDelay(8000), 3000)
  player.adjust(4250)
  assert.deepEqual(commands, [['delay', { value: 3000 }]])
})
test('browsing never starts room playback and a late ready signal cannot revive a cancelled connection', (t) => {
  const { player, commands, phases } = viewer(t)
  for (const message of [
    'loading',
    'hello',
    'prepared',
    'playing',
    'film.open',
    'consent',
    'prompt',
  ]) {
    player.receive(message)
    player.begin()
  }
  player.receive('selected')
  player.receive('prepared')
  assert.equal(player.connected, false)
  assert.equal(player.armed, false)
  player.begin()
  player.begin()
  assert.equal(player.armed, true)
  player.cancel()
  player.receive('prepared')
  player.receive('playing')
  assert.equal(player.armed, false)
  assert.equal(player.audio, null)
  assert.deepEqual(
    commands.map((c) => c[0]),
    ['delay', 'prepare', 'stop'],
  )
  assert.equal(phases.at(-1), 'selected')
})
test('different pages, protected media and closing discard audio and stale notifications', (t) => {
  const { player, commands, phases, connect } = viewer(t)
  connect()
  player.receive('loading')
  assert.equal(player.audio, null)
  player.receive('selected')
  player.begin()
  player.receive('protected')
  player.begin()
  player.receive('prepared')
  assert.equal(player.phase, 'error')
  player.receive('selected')
  assert.equal(player.error, '')
  assert.equal(player.phase, 'selected')
  assert.equal(player.armed, false)
  player.close()
  player.close()
  player.receive('selected')
  player.receive('loading')
  assert.equal(phases.at(-1), 'selected')
  assert.deepEqual(
    commands.map((c) => c[0]),
    ['prepare', 'stop', 'close'],
  )
})
test('only fresh, well-formed stereo packets go to an active encoder', (t) => {
  const { player, packets, connect } = viewer(t)
  const values = new Int16Array(2304)
  values[0] = -32001
  values[1] = 14536
  const block = Buffer.from(values.buffer).toString('base64')
  const packet = 'A3123:' + block
  player.receive(packet)
  assert.equal(packets.length, 0)
  connect()
  for (const message of [
    'A:' + block,
    'A2:/',
    'A0:' + block,
    'A3.1:' + block,
    'A1e3:' + block,
    'A11:' + block.slice(1) + '?',
    packet,
    packet,
    'A3122:' + block,
  ]) {
    player.receive(message)
  }
  assert.equal(packets.length, 1)
  assert.equal(packets[0].stamp, 3123)
  assert.deepEqual(packets[0].samples, values)
  player.receive('seek')
  assert.equal(packets[1], 'seek')
  player.receive('browse')
  player.receive('A3124:' + block)
  assert.equal(packets.length, 2)
})
function worklet() {
  const messages = []
  let Processor
  vm.runInNewContext(readFileSync(new URL('../web/film-tap.js', import.meta.url), 'utf8'), {
    registerProcessor(name, impl) {
      assert.equal(name, 'soyes-soundtrack')
      Processor = impl
    },
    sampleRate: 44100,
    AudioWorkletProcessor: class {
      port = {
        postMessage(data) {
          messages.push(data)
        },
      }
    },
  })
  const tap = new Processor({ processorOptions: { panel: true } })
  const silent = [new Float32Array(128), new Float32Array(128)]
  function run(count) {
    for (let i = 0; i < count; i++) tap.process([silent], [silent])
    for (const ch of silent) assert.ok(ch.every((v) => v === 0))
  }
  const input = (data) => tap.port.onmessage({ data })
  const add = (stamp) =>
    input({ stamp, samples: Int16Array.from({ length: 2304 }, (_, i) => (i % 2 ? -stamp : stamp)) })
  return { tap, messages, input, add, run }
}
test('the panel worklet keeps channels and order, reports its actual audio clock and never echoes locally', () => {
  const { messages, add, run } = worklet()
  add(128)
  add(256)
  run(36)
  assert.equal(messages.length, 1)
  assert.ok(messages.shift().every((a) => a.every((n) => n === 0)))
  add(512)
  add(1024)
  run(36)
  const [left, right] = messages.pop()
  assert.deepEqual(
    messages.map((m) => m.stamp),
    [128, 256, 512, 1024],
  )
  for (let n = 0; n < 4608; n++) {
    assert.equal(left[n], 128 << Math.floor(n / 1152))
    assert.equal(right[n], -left[n])
  }
})
test('seek and calibration drop old samples even in a partial frame, and backlog is bounded', () => {
  const { tap, messages, add, input, run } = worklet()
  for (let i = 1; i <= 80; i++) add(i)
  assert.ok(tap.blocks.length <= 6)
  input('seek')
  add(42)
  add(43)
  add(44)
  run(1)
  input('seek')
  run(35)
  const [left, right] = messages.pop()
  assert.equal(left[127], 42)
  assert.equal(right[127], -42)
  assert.ok(left.slice(128).every((v) => v === 0))
  messages.length = 0
  add(13)
  add(14)
  add(15)
  input('cue')
  run(36)
  assert.equal(messages.length, 1)
  const [a, b] = messages.pop()
  assert.deepEqual(a, b)
  assert.ok(Math.max(...a) > 3000)
  input('cancel')
  run(36)
  assert.ok(messages.pop().every((arr) => arr.every((n) => n === 0)))
})
