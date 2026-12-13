// SoYes · MIT · Shared with ui/timedMix.mjs
// Whole-song selection. The first path to each total wins, so the
// already-shuffled library stays varied and fresh songs have priority.
export function timedMix(pool, seconds, recent = new Set()) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) return []
  const seen = new Set(),
    fresh = [],
    repeats = []
  const lower = (s) =>
    String(s || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
  for (const song of pool.slice(0, 100)) {
    if (!Number.isInteger(song.duration) || song.duration <= 0 || song.duration > seconds) continue
    const key = lower(song.artist) + '\n' + lower(song.title || song.id)
    if (seen.has(key)) continue
    seen.add(key)
    if (recent.has(song.id)) repeats.push(song)
    else fresh.push(song)
  }
  const via = new Int16Array(seconds + 1).fill(-1)
  via[0] = 0
  const songs = fresh.concat(repeats)
  let best = 0
  for (let i = 0; i < songs.length && best < seconds; i++) {
    if (i === fresh.length && best && seconds - best <= 15) break
    const d = songs[i].duration
    for (let t = seconds; t >= d; t--) {
      if (via[t] === -1 && via[t - d] !== -1) {
        via[t] = i
        if (t > best) best = t
      }
    }
  }
  const found = []
  for (let t = best; t > 0;) {
    const song = songs[via[t]]
    found.unshift(song)
    t -= song.duration
  }
  // Skip to a different artist when a nearby song can break a run.
  for (let i = 1; i < found.length; i++) {
    const last = lower(found[i - 1].artist)
    if (!last || lower(found[i].artist) !== last) continue
    const next = found.findIndex((s, j) => j > i && lower(s.artist) !== last)
    if (next >= 0) found.splice(i, 0, found.splice(next, 1)[0])
  }
  return found
}

// The desktop selector above runs locally against this fictional library.
const library = [
  ['Midnight Drive', 'Arc Meridian', 253, 13],
  ['Fading Light', 'Echo District', 215, 14],
  ['An Endless Summer', 'Maya Rivers', 215, 6],
  ['Overload', 'Horizon Club', 214, 1],
  ['After Dark', 'Neon Atlas', 316, 8],
  ['Undertow', 'Sea State', 287, 15],
  ['Ghosts of Kyoto', 'Signal Theory', 225, 12],
  ['Polychrome', 'Vanta', 195, 7],
  ['In the Static', 'Northern Lines', 299, 0],
  ['Outside In', 'Pale Gold', 264, 5],
  ['Slow Train', 'Valley Radio', 233, 9],
  ['Sunday Sun', 'Foxgloves', 245, 3],
  ['Turn the Page', 'Elena Hart', 176, 10],
  ['Pine & Stone', 'Pale Gold', 222, 4],
  ['London Rain', 'Arc Meridian', 280, 11],
  ['Still Life', 'Echo District', 328, 14],
  ['Canal Walk', 'Fifty Fathoms', 248, 2],
  ['New Ground', 'Signal Theory', 208, 12],
  ['Written Down', 'Silver Fern', 286, 5],
  ['Everything Else', 'Sea State', 199, 15],
  ['Stay a Little', 'Foxgloves', 147, 3],
  ['Beacons', 'Neon Atlas', 315, 8],
  ['Start Again', 'Valley Radio', 201, 9],
  ['Platform One', 'Maya Rivers', 182, 6],
].map(([title, artist, duration, cover], id) => ({ title, artist, duration, cover, id }))

const demoMix = document.querySelector('[data-mix-demo]')
if (demoMix) {
  const pick = demoMix.querySelector('select')
  const reroll = demoMix.querySelector('button')
  const output = demoMix.querySelector('output')
  const songs = demoMix.querySelector('ol')
  const scale = demoMix.querySelector('.scale')
  const lengthOf = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
  let order = library.slice()

  function el(type, copy) {
    const element = document.createElement(type)
    if (copy) element.textContent = copy
    return element
  }

  function draw(skip) {
    const budget = Number(pick.value) * 60
    const playlist = timedMix(order.filter((t) => t.title !== skip), budget)
    const total = playlist.reduce((s, t) => s + t.duration, 0)
    output.textContent = playlist.length + ' tracks · ' + lengthOf(total)
    scale.replaceChildren()
    songs.replaceChildren()
    for (const { title, artist, cover, duration } of playlist) {
      const segment = el('span')
      segment.style.flex = String(duration)
      scale.append(segment)
      const song = el('li')
      const sleeve = el('span')
      sleeve.style.backgroundPosition =
        ((cover % 4) / 3) * 100 + '% ' + (Math.floor(cover / 4) / 3) * 100 + '%'
      const description = el('div')
      description.append(el('strong', title), el('span', artist))
      song.append(sleeve, description, el('span', lengthOf(duration)))
      songs.append(song)
    }
    if (total < budget) {
      const rest = el('span')
      rest.style.flex = String(budget - total)
      rest.style.background = 'transparent'
      scale.append(rest)
    }
    songs.scrollTop = 0
  }
  reroll.addEventListener('click', () => {
    const first = songs.querySelector('strong')?.textContent
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    // Leave the previous opener out for one draw, even for a short mix.
    draw(first)
  })
  pick.addEventListener('change', () => draw())
  draw()
  demoMix.hidden = false
}
