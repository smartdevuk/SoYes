import React, { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  Play,
  Pause,
  X,
  Speaker,
  Clock3,
  RotateCcw,
  RotateCw,
  Minus,
  Plus,
  Volume2,
  VolumeX,
  AudioLines,
  LoaderCircle,
  Search,
} from 'lucide-react'
import { call, useApp, Range } from './shared'
import { Delay } from './Video'
import { PanelPlayer, webDelay } from './online.mjs'
import { setScreen } from './cinema'
import './OnlineVideo.css'

export const supportsPanel = typeof window.soyesVideoPanel === 'function'

const labels = {
  loading: 'Opening YouTube…',
  consent: 'Choose your YouTube preferences to continue.',
  prompt: 'Finish the open dialog in YouTube to continue.',
  browse: 'Choose a video, then confirm where to play the sound.',
  connecting: 'Connecting to the room…',
  playing: 'Playing',
  paused: 'Paused',
  muted: 'Muted',
  stalled: 'Tap the video in YouTube to enable sound.',
  buffering: 'Buffering…',
}

function IconButton({ label, click, children, disabled = false, cls = '' }) {
  return (
    <button
      className={'icon ' + cls}
      aria-label={label}
      title={label}
      onClick={click}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
export default function OnlineVideo({ query, room, group, output, done }) {
  const { prefs, patch, room: currentRoom, group: currentGroup, now, send } = useApp()
  const ref = useRef(null),
    frame = useRef(null),
    source = useRef(null),
    badge = useRef(null)
  const [phase, step] = useState('loading'),
    [message, warn] = useState(''),
    [measure, test] = useState(false)
  const [text, edit] = useState(query)
  const saveDelay = useRef(null)
  const [full, expand] = useState(false),
    fullscreen = useRef(false)
  const [delay, update] = useState(() =>
    webDelay(prefs.webPictureDelay?.[room.coordinator] ?? prefs.pictureDelay?.[room.coordinator]),
  )
  const sameRoom =
    currentRoom?.id === room.id &&
    currentGroup.length === group.length &&
    group.every((a) => currentGroup.some((b) => b.id === a.id))
  const active = !!source.current?.connected
  const canVolume = active && sameRoom && Number.isFinite(now?.volume) && now.volume >= 0
  const paused = phase === 'paused'
  function persist() {
    if (saveDelay.current === null) return
    clearTimeout(saveDelay.current)
    saveDelay.current = null
    const n = source.current.delay
    patch((p) => ({ webPictureDelay: { ...p.webPictureDelay, [room.coordinator]: n } }))
  }
  function move() {
    if (!source.current || !frame.current) return
    source.current.send('layout', { bounds: area() })
  }
  function area() {
    if (!frame.current) return {}
    const { left, top, right, bottom } = frame.current.getBoundingClientRect()
    return { left, top, right, bottom, width: innerWidth, height: innerHeight }
  }
  function closeScreen() {
    if (!fullscreen.current) return
    fullscreen.current = false
    expand(false)
    setScreen('leave').catch(() => {})
  }
  function leave() {
    if (fullscreen.current) {
      source.current.send('exitFull')
      closeScreen()
    } else done()
  }
  useEffect(() => {
    const modal = ref.current
    const id = crypto.randomUUID()
    modal.showModal()
    const player = new PanelPlayer({
      room,
      delay,
      members: group.map((r) => r.id),
      request: call,
      command: (action, data) =>
        window.soyesVideoPanel(location.hash.slice(1), { id, action, ...data }),
      status: (phase, message) => {
        step(phase)
        warn(message)
        if (!player.connected) {
          test(false)
          closeScreen()
        }
      },
      screen: (value) => {
        if (value === fullscreen.current) return
        if (!value) return closeScreen()
        fullscreen.current = true
        expand(true)
        setScreen('enter').catch(() => {
          player.send('exitFull')
          closeScreen()
        })
      },
    })
    source.current = player
    window.soyesRoomVideo = (key, value) => {
      if (key === id) player.receive(value)
    }
    const observer = new ResizeObserver(move)
    observer.observe(frame.current)
    window.addEventListener('resize', move)
    const exit = () => {
      persist()
      player.close()
    }
    window.addEventListener('pagehide', exit)
    player.open(query, area())
    return () => {
      window.removeEventListener('resize', move)
      window.removeEventListener('pagehide', exit)
      observer.disconnect()
      delete window.soyesRoomVideo
      closeScreen()
      persist()
      player.close()
      source.current = null
      clearTimeout(badge.current)
      modal.close()
    }
  }, [])
  useLayoutEffect(() => {
    move()
  }, [measure, full, phase])
  function adjust(value) {
    const n = webDelay(value)
    source.current.adjust(n)
    update(n)
    clearTimeout(saveDelay.current)
    saveDelay.current = setTimeout(persist, 200)
  }
  async function volume(action, value) {
    if (!canVolume) return
    try {
      await send(action, { id: room.id, group: group.length > 1, value })
    } catch {
      warn('Check the room connection.')
      clearTimeout(badge.current)
      badge.current = setTimeout(() => warn(''), 4000)
    }
  }
  function find(e) {
    e.preventDefault()
    const p = source.current
    if (!p) return
    if (phase !== 'loading') p.send('search', { query: text.trim() })
  }
  function keys(e) {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (measure) test(false)
      else leave()
      return
    }
    if (
      measure ||
      !active ||
      e.target.closest('input') ||
      (e.key === ' ' && e.target.closest('button')) ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    )
      return
    const action = {
      ' ': 'toggle',
      k: 'toggle',
      j: 'rewind',
      l: 'forward',
      ArrowLeft: 'rewind',
      ArrowRight: 'forward',
    }[e.key]
    if (action) {
      e.preventDefault()
      source.current.send(action)
    }
  }
  return createPortal(
    <dialog
      className={
        'videoSync panelDialog' + (full ? ' panelFull' : '') + (measure ? ' panelTest' : '')
      }
      aria-label="Watch YouTube in SoYes"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (measure) test(false)
        else leave()
      }}
      onKeyDown={keys}
    >
      <div className="panelShell">
        <div className="panelBar">
          <IconButton
            label="Previous YouTube page"
            click={() => source.current.send('back')}
            disabled={phase === 'loading'}
          >
            <ArrowLeft />
          </IconButton>
          <b>YouTube</b>
          <form onSubmit={find}>
            <Search />
            <input
              type="search"
              aria-label="Find another YouTube video"
              value={text}
              maxLength={300}
              onChange={(e) => edit(e.target.value)}
              placeholder="Search or paste a video link"
            />
            <button type="submit" aria-label="Search YouTube" disabled={phase === 'loading'}>
              Search
            </button>
          </form>
          <span className="panelOutput">
            <Speaker />
            <b>{output}</b>
          </span>
          <IconButton label="Close YouTube" click={done}>
            <X />
          </IconButton>
        </div>
        <div className="panelSurface" ref={frame}>
          {phase === 'loading' && (
            <span>
              <LoaderCircle />
              Opening YouTube…
            </span>
          )}
        </div>
        <div className="panelDock">
          {active ? (
            <>
              <div className="panelTransport">
                <IconButton label="Back 10 seconds" click={() => source.current.send('rewind')}>
                  <RotateCcw />
                </IconButton>
                <IconButton
                  cls="panelPlay"
                  label={phase === 'muted' ? 'Unmute video' : paused ? 'Play video' : 'Pause video'}
                  click={() => source.current.send('toggle')}
                >
                  {phase === 'muted' ? <VolumeX /> : paused ? <Play /> : <Pause />}
                </IconButton>
                <IconButton label="Forward 10 seconds" click={() => source.current.send('forward')}>
                  <RotateCw />
                </IconButton>
              </div>
              <div className="panelOffset">
                <IconButton
                  label="Picture 50 ms earlier"
                  disabled={!delay}
                  click={() => adjust(delay - 50)}
                >
                  <Minus />
                </IconButton>
                <label>
                  <span>
                    Picture delay <output>{(delay / 1000).toFixed(2)} s</output>
                  </span>
                  <input
                    aria-label="Picture delay in milliseconds"
                    type="range"
                    min={0}
                    max={3000}
                    step={10}
                    value={delay}
                    onChange={(e) => adjust(Number(e.target.value))}
                  />
                </label>
                <IconButton
                  label="Picture 50 ms later"
                  disabled={delay >= 3000}
                  click={() => adjust(delay + 50)}
                >
                  <Plus />
                </IconButton>
                <button className="btn" onClick={() => test(true)}>
                  <AudioLines />
                  Measure
                </button>
              </div>
              {canVolume ? (
                <div className="panelVolume">
                  <IconButton
                    label={(now.mute ? 'Unmute ' : 'Mute ') + output}
                    click={() => volume('mute', !now.mute)}
                  >
                    {now.mute ? <VolumeX /> : <Volume2 />}
                  </IconButton>
                  <Range
                    label="YouTube room volume"
                    value={now.volume}
                    onChange={(n) => volume('volume', n)}
                  />
                </div>
              ) : (
                <span />
              )}
              <div className="panelHint" role="status">
                {message ||
                  (!sameRoom
                    ? 'The group changed. Close the player and choose your room again.'
                    : phase === 'muted'
                      ? 'The video is muted.'
                      : phase === 'stalled'
                        ? labels.stalled
                        : phase === 'buffering'
                          ? labels.buffering
                          : '')}
              </div>
            </>
          ) : (
            <>
              <span role="status" className="panelPrompt">
                {phase === 'connecting' ? <LoaderCircle /> : <Clock3 />}
                {message ||
                  (phase === 'selected'
                    ? sameRoom
                      ? 'The video will replace what’s playing in ' + output + '.'
                      : 'Choose your room again before playing.'
                    : labels[phase])}
              </span>
              {phase === 'selected' && (
                <button
                  className="btn primary panelConnect"
                  disabled={!sameRoom}
                  onClick={() => source.current.begin()}
                >
                  <Play />
                  Play on {output}
                </button>
              )}
              {phase === 'connecting' && (
                <button className="btn" onClick={() => source.current.cancel()}>
                  Cancel
                </button>
              )}
              {phase === 'error' && (
                <button
                  className="btn"
                  onClick={() => {
                    source.current.clear()
                    source.current.error = ''
                    source.current.show('loading')
                    source.current.open(text, area())
                  }}
                >
                  Try again
                </button>
              )}
            </>
          )}
        </div>
        {measure && source.current && (
          <Delay movie={source.current} accept={adjust} maximum={3000} done={() => test(false)} />
        )}
      </div>
    </dialog>,
    document.body,
  )
}
