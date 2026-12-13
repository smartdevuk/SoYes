// Renders the tour and link previews with the actual screenshot files.
async (files) => {
  const images = {}
  await Promise.all(Object.keys(files).map(async name => {
    if (['Space', 'Inter', 'Plex'].includes(name)) {
      const face = new FontFace(name, 'url(' + files[name] + ')', { weight: name === 'Plex' ? '500' : '300 700' })
      document.fonts.add(await face.load())
    } else {
      const img = new Image()
      img.src = files[name]
      await img.decode()
      images[name] = img
    }
  }))
  const canvas = document.querySelector('canvas')
  const c = canvas.getContext('2d', { alpha: false })
  const W = 1600, H = 900
  const mint = '#42f5cf', text = '#f6f9ff', secondary = '#c0cbd9'
  const ease = v => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3)
  const type = (s, x, y, face, ink = text, tracking = 0) => {
    c.fillStyle = ink
    c.font = face
    c.letterSpacing = tracking + 'px'
    c.fillText(s, x, y)
    return c.measureText(s).width
  }

  function box(x, y, w, h, radius, fill, stroke, width = 1) {
    c.beginPath()
    c.roundRect(x, y, w, h, radius)
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (stroke) {
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke()
    }
  }

  function background(t) {
    c.fillStyle = '#06090d'
    c.fillRect(0, 0, W, H)
    for (const [x, y, colour] of [[1100, 240, '#0c4f4c85'], [1460, 750, '#29265f78']]) {
      const gradient = c.createRadialGradient(x, y, 10, x + 55*Math.sin(t / 2), y, 760)
      gradient.addColorStop(0, colour)
      gradient.addColorStop(1, '#06090d00')
      c.fillStyle = gradient
      c.fillRect(0, 0, W, H)
    }
    // A quiet, gently moving signal behind the app windows.
    for (let j = 0; j < 13; j++) {
      c.beginPath()
      for (let x = 480; x <= W; x += 5) {
        const y = 473 + 108 * Math.sin(x / 180 + .32*t + j*.08) + j*6
        c.lineTo(x, y)
      }
      c.strokeStyle = 'rgba(61,240,204,0.063)'
      c.lineWidth = 1.4
      c.stroke()
    }
  }

  function brand(x, y, scale) {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    c.drawImage(images.logo, 0, 0, 68, 68)
    const n = type('So', 83, 52, '700 53px Space', text, -3)
    type('Yes', 83 + n, 52, '700 53px Space', mint, -3)
    c.restore()
  }

  function screen(name, x, y, width, radius = 19, crop) {
    const img = images[name]
    const [sx, sy, sw, sh] = crop || [0, 0, img.width, img.height]
    const height = width * sh / sw
    c.save()
    c.shadowColor = '#000b'
    c.shadowBlur = 48
    c.shadowOffsetY = 18
    box(x - 7, y - 7, width + 14, height + 14, radius + 7, '#05080d', '#34434c', 2)
    c.shadowBlur = 0
    c.shadowColor = 'transparent'
    box(x, y, width, height, radius)
    c.clip()
    c.drawImage(img, sx, sy, sw, sh, x, y, width, height)
    c.restore()
  }

  const scenes = [
    ['YOUR SONOS CONTROLLER', 'Your music.', 'Every room.', ['A free Sonos controller', 'for desktop and Android.']],
    ['FIT TO TIME', '15 minutes.', 'Four songs.', ['Build a mix that fits.', 'Every song plays in full.']],
    ['ROOM SCENES', 'A quieter', 'kitchen.', ['Save each room’s volume', 'with the music you want.']],
    ['QUIET FOR A MOMENT', 'Someone’s', 'at the door.', ['Press V to turn it down.', 'Restore skips changed rooms.']],
    ['LISTEN TOGETHER', 'They vote.', 'You queue.', ['Share a shortlist by QR code.', 'Approve the next song.']],
    ['TABLET REMOTE', 'An iPad in', 'the kitchen.', ['Scan the desktop code.', 'Control music in Safari.']],
    ['VIDEO  /  TRY THE 20S CLIP', 'Watch here.', 'Hear it there.', ['Delay the picture to match', 'the sound on your speakers.']],
    ['SOYES.APP', 'Free and', 'open source.', ['Windows, Mac, Linux', 'and Android. No sign-up.']],
  ]
  function story([label, a, b, copy], t, x = 94, scale = 1) {
    c.save()
    c.translate(x, 0)
    const pulse = [21, 39, 24, 46, 31, 17]
    for (let i = 0; i < pulse.length; i++) {
      const height = pulse[i] * (.86 + .14 * Math.sin(10*t + i))
      box(i*8, 261 - height / 2, 4, height, 2, mint)
    }
    type(label, 68, 269, '500 23px Plex', mint, 2.2)
    c.font = '700 99px Space'
    c.letterSpacing = '-5px'
    const size = Math.min(99, 99 * 570 / Math.max(c.measureText(a).width, c.measureText(b).width))*scale
    type(a, -4, 395, '700 ' + size + 'px Space', text, -size*.052)
    type(b, -4, 395+size*1.03, '700 ' + size + 'px Space', mint, -size*.052)
    for (const [i, line] of copy.entries()) type(line, 0, 598 + i*49, '450 33px Inter', secondary, -.85)
    c.restore()
  }

  function show(index, time, t) {
    const entry = ease(time / .52)
    const dx = 68 * (1 - entry)
    c.save()
    c.globalAlpha = .23 + .77*entry
    story(scenes[index], t, 94 - dx*.48)
    c.translate(dx, 0)
    const shift = 9 * Math.sin(time*.88)
    if (index === 0 || index === 7) {
      screen('desktop-home', 685, 155 + shift, 896)
      screen('android-sonos', 1217, 272 - shift*.7, 249, 27)
    } else if (index === 1) {
      // The second view crops into the running time and complete track list.
      const k = ease((time-.53) / 2.18)
      const width = 1550 - 562*k
      screen('desktop-timed', 682, 188, 865, 20, [50 + 190*k, 14 + 68*k, width, width * .59])
    } else if (index === 2) {
      screen('android-rooms', 799, 153 + shift, 285, 27)
      screen('android-scenes', 1113, 83 - shift, 322, 32)
    } else if (index === 3) {
      screen('desktop-house', 681, 142 + shift, 862, 20, [229, 150, 830, 590])
      const q = ease((time - .66) / .3) - ease((time - 2.89) / .3)
      c.globalAlpha = q
      box(716, 461 + shift, 201, 37, 10, '#42f5cf17', mint, 3)
      box(804, 520 + shift, 76, 76, 15, '#0a141ef9', '#7cfce4', 2)
      type('V', 828, 571 + shift, '600 41px Space')
    } else if (index === 4) {
      screen('desktop-together', 683, 175 + shift, 841, 21, [237, 148, 1055, 691])
      screen('desktop-guest', 1203, 112 - shift, 298, 29)
    } else if (index === 5) {
      screen('tablet-remote', 708, 156 - shift, 804, 25)
    } else if (index === 6) {
      window.drawFrame(time)
      images.reference = window.reference
      screen('reference', 690, 207, 847)
    }
    c.restore()
  }

  window.frame = t => {
    canvas.width = W
    canvas.height = H
    c.imageSmoothingQuality = 'high'
    background(t)
    brand(89, 70, .97)
    const index = Math.floor(t / 4)
    const time = t % 4
    show(index, index === 0 ? time+1 : time, t)
    type('0'+(index+1)+'   /   08', 93, 808, '500 22px Plex', '#91aab9')
    for (let i=0; i<8; i++) {
      box(287+i*58, 798, 49, 4, 2, '#30424c')
      box(287+i*58, 798, 49*Math.min(1, Math.max(0, t/4-i)), 4, 2, mint)
    }
    if (time > 3.75) {
      c.fillStyle = 'rgba(6,9,13,'+ ((time - 3.75) * (index === 7 ? 3.3 : 2.55)) +')'
      c.fillRect(0,0,W,H)
    }
    return canvas.toDataURL('image/jpeg', .966).split(',')[1]
  }

  window.card = ([a, b, name, category, dual]) => {
    canvas.width = 1200
    canvas.height = 630
    c.save()
    c.scale(.75, .75)
    c.imageSmoothingQuality = 'high'
    background(1)
    brand(76, 76, 1.09)
    story([category, a, b, []], 1.5, 81, 1.02)
    type('soyes.app', 81, 701, '500 34px Plex', secondary)
    if (dual) {
      screen(dual, 820, 162, 275, 28)
      screen(name, 1140, 74, 302, 28)
    } else {
      const height = 848 * images[name].height / images[name].width
      screen(name, 695, (840 - height) / 2, 848, 21)
      if (name === 'desktop-home' && a === 'Your music.') screen('android-sonos', 1245, 254, 240, 24)
    }
    c.restore()
    return canvas.toDataURL('image/jpeg', .93).split(',')[1]
  }
}
