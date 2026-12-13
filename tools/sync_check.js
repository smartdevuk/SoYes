async ([titleFont, monoFont, logo]) => {
  for (const [name, file, weight] of [
    ["Space", titleFont, "300 700"],
    ["Plex", monoFont, "500"],
  ]) {
    const face = new FontFace(name, "url(" + file + ")", { weight })
    document.fonts.add(await face.load())
  }
  const mark = new Image()
  mark.src = logo
  await mark.decode()
  const canvas = document.querySelector("canvas")
  const ctx = canvas.getContext("2d")
  const mint = "#42f5cf"
  const white = "#f5faff"
  const dim = "#a4b8cd"

  function line(x1, y1, x2, y2, colour, weight = 2) {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = colour
    ctx.lineWidth = weight
    ctx.stroke()
  }
  function disc(x, y, radius, colour) {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, 2 * Math.PI)
    ctx.fill()
  }
  function type(value, x, y, font, colour = white, align = "center") {
    ctx.textAlign = align
    ctx.fillStyle = colour
    ctx.font = font
    ctx.fillText(value, x, y)
  }
  const field = ctx.createRadialGradient(640, 352, 8, 640, 352, 760)
  field.addColorStop(0, "#113034")
  field.addColorStop(0.52, "#0a171f")
  field.addColorStop(1, "#090e15")

  window.drawFrame = t => {
    ctx.fillStyle = field
    ctx.fillRect(0, 0, 1280, 720)
    ctx.drawImage(mark, 62, 45, 52, 52)
    type("So", 125, 84, "700 38px Space", white, "left")
    type("Yes", 170, 84, "700 38px Space", mint, "left")
    type("SYNC CHECK  /  01", 1206, 79, "500 21px Plex", mint, "right")
    type("Listen for the chime at the centre", 640, 195, "700 54px Space")

    // Fixed scale, one tick per 50 ms near the centre.
    const x = at => 640 - 464 * Math.cos(at * Math.PI / 2)
    const phase = (t + 1) % 2
    line(176, 352, 1104, 352, "#36535c")
    for (let i = -20; i <= 20; i++) {
      if (i === 0 || Math.abs(i) > 18) continue
      const px = x(1 + i / 20)
      const h = i % 5 === 0 ? 22 : 9
      line(px, 352 - h, px, 352 + h, "#45636f")
    }
    line(640, 262, 640, 442, mint, 4)
    for (const s of [-1, 1]) {
      line(629, 352 + s * 101, 640, 352 + s * 91, mint, 4)
      line(651, 352 + s * 101, 640, 352 + s * 91, mint, 4)
    }
    if (phase < 0.44) {
      ctx.globalAlpha = Math.pow(1 - phase / 0.44, 2)
      ctx.strokeStyle = mint
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(640, 352, 35 + phase * 215, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    for (let i = 18; i >= 1; i--) {
      ctx.globalAlpha = 0.6 * (1 - i / 19)
      disc(x(t - i * 0.013), 352, 14 - i * 0.65, mint)
    }
    ctx.globalAlpha = 1
    ctx.shadowColor = "#00ffbf"
    ctx.shadowBlur = 35
    disc(x(t), 352, 20, mint)
    ctx.shadowBlur = 0
    disc(x(t), 352, 14, "#ffffff")
    line(640, 520, 640, 610, "#2e4751")
    type("PICTURE FIRST", 355, 545, "500 22px Plex", dim)
    type("Delay the picture  +50 ms", 355, 596, "600 34px Space", mint)
    type("SOUND FIRST", 925, 545, "500 22px Plex", dim)
    type("Show it earlier  −50 ms", 925, 596, "600 34px Space", mint)
    return canvas.toDataURL("image/png").split(",")[1]
  }
}
