'use strict'
const $ = (selector, base = document) => base.querySelector(selector)
const all = (selector, base = document) => [...base.querySelectorAll(selector)]
const screens = all('[data-screen]')
const zoom = $('#zoom')
const demo = $('#demo')
const menu = $('#hamburger')
const source = $('.source')
const video = $('video')
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let activeScreen = 'desktop'

function navigation(open) {
  $('#nav').classList.toggle('open', open)
  menu.setAttribute('aria-expanded', String(open))
  if (open) source.open = false
}
menu.addEventListener('click', () => navigation(menu.getAttribute('aria-expanded') !== 'true'))
document.addEventListener('click', (event) => {
  if (!source.contains(event.target) || event.target.closest('a')) source.open = false
  if (!menu.contains(event.target)) navigation(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (source.open) {
      source.open = false
      $('summary', source).focus()
    }
    if (menu.getAttribute('aria-expanded') === 'true') {
      navigation(false)
      menu.focus()
    }
  }
})
const navlinks = all('#nav a')
function navHighlight() {
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 3
  let current = navlinks[0]
  for (const link of navlinks.slice(1)) {
    if (bottom || $(link.hash).getBoundingClientRect().top <= innerHeight * 0.35) current = link
  }
  for (const link of navlinks) {
    if (link === current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
addEventListener('scroll', navHighlight, { passive: true })
navHighlight()

function screen(name) {
  activeScreen = name
  for (const el of screens) {
    const on = el.dataset.screen === name
    el.setAttribute('aria-pressed', String(on))
    $('#' + el.dataset.screen + '-panel').hidden = !on
  }
}
screens.forEach((el) => el.addEventListener('click', () => screen(el.dataset.screen)))
if (matchMedia('(max-width:740px)').matches) screen('android')
else if (matchMedia('(pointer:coarse) and (max-width:1366px)').matches) screen('tablet')
function selectShot(button) {
  const panel = button.closest('.tour')
  all('[data-slide]', panel).forEach((b) => b.setAttribute('aria-pressed', String(b === button)))
  const target = $('.capture', panel)
  if (target.getAttribute('src') === button.dataset.src) return
  target.loading = 'eager'
  target.src = button.dataset.src
  target.alt = $('span', button).firstChild.textContent + '. ' + $('.detail', button).textContent
  target.width = Number(button.dataset.width)
  target.height = Number(button.dataset.height)
  if (!prefersReducedMotion.matches && target.animate)
    target.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 230 })
}
all('[data-slide]').forEach((b) => b.addEventListener('click', () => selectShot(b)))
function showDialog(dialog) {
  if (!dialog.open) dialog.showModal()
}
let group = [],
  index = 0
function navigate(step) {
  index = (index + step + group.length) % group.length
  const choice = group[index]
  const item = choice.dataset.slide
  const caption = $('span', choice).firstChild.textContent
  const image = $('#expanded')
  if (image.getAttribute('src') !== choice.dataset.src) image.src = choice.dataset.src
  image.alt = caption + '. ' + $('.detail', choice).textContent
  $('#viewerTitle').textContent = ({ android: 'Android', desktop: 'Desktop', tablet: 'Tablet' }[item.split('-')[0]]) + ' · ' + caption
}
function openShots(name, first = false) {
  group = all('#' + name + '-panel [data-slide]')
  index = first ? 0 : group.findIndex((el) => el.getAttribute('aria-pressed') === 'true')
  navigate(0)
  showDialog(zoom)
}
all('.viewshot').forEach((el) => el.addEventListener('click', () => openShots(activeScreen)))
$('.onstage').addEventListener('click', () => openShots('android', true))
$('#prev').addEventListener('click', () => navigate(-1))
$('#next').addEventListener('click', () => navigate(1))
zoom.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') navigate(-1)
  if (event.key === 'ArrowRight') navigate(1)
})
let start = null
zoom.addEventListener(
  'touchstart',
  (e) => {
    start = e.touches.length === 1 ? e.touches[0].clientX : null
  },
  { passive: true },
)
zoom.addEventListener(
  'touchend',
  (e) => {
    if (start === null || e.touches.length) return
    const delta = e.changedTouches[0].clientX - start
    if (Math.abs(delta) > 54) navigate(delta < 0 ? 1 : -1)
    start = null
  },
  { passive: true },
)
$('.watch').addEventListener('click', () => {
  showDialog(demo)
  video.play().catch(() => {})
})
demo.addEventListener('close', () => {
  video.pause()
  video.currentTime = 0
})
$('#qrbutton').addEventListener('click', () => showDialog($('#qr')))
all('dialog').forEach((d) => {
  $('.close', d).addEventListener('click', () => d.close())
  d.addEventListener('click', (event) => {
    const r = d.getBoundingClientRect()
    if (
      event.target === d &&
      (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
    )
      d.close()
  })
})
