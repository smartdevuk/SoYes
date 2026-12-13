// Pages remain readable and downloads work even if JavaScript is disabled.
;(() => {
  const nav = document.querySelector('#nav')
  if (!document.querySelector('#screenshots')) {
    const menu = document.querySelector('#hamburger')
    const source = document.querySelector('details.source')
    const setMenu = (open) => {
      menu.setAttribute('aria-expanded', String(open))
      nav.classList.toggle('open', open)
      if (open) source.open = false
    }
    menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')))
    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target)) setMenu(false)
      if (!source.contains(e.target) || e.target.closest('a')) source.open = false
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (source.open) {
          source.open = false
          source.querySelector('summary').focus()
        }
        if (nav.classList.contains('open')) {
          setMenu(false)
          menu.focus()
        }
      }
    })
    const dialog = document.querySelector('#fullshot')
    if (dialog) {
      document.querySelectorAll('.shot-link').forEach((link) =>
        link.addEventListener('click', (e) => {
          if (!dialog.showModal || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
          e.preventDefault()
          const image = dialog.querySelector('img')
          image.src = link.href
          image.alt = link.querySelector('img').alt
          dialog.showModal()
        }),
      )
      dialog.querySelector('button').addEventListener('click', () => dialog.close())
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close()
      })
    }
    const sectionLinks = [...document.querySelectorAll('.contents a[href^="#"]')]
    const highlight = () => {
      const sections = sectionLinks.filter(
        (a) => document.getElementById(a.hash.slice(1))?.getBoundingClientRect().top < innerHeight * 0.35,
      )
      const current = sections.at(-1) || sectionLinks[0]
      for (const a of sectionLinks)
        if (a === current) a.setAttribute('aria-current', 'location')
        else a.removeAttribute('aria-current')
    }
    if (sectionLinks.length) {
      addEventListener('scroll', highlight, { passive: true })
      highlight()
    }
  }
  // Count installer link clicks using the existing Apache access log.
  // No persistent client ID, third-party endpoint, referral URL or cookie.
  if (location.hostname !== 'soyes.app' || navigator.doNotTrack === '1' || navigator.globalPrivacyControl)
    return
  const log = (e) => {
    if (!e.isTrusted || e.defaultPrevented || (e.type === 'auxclick' && e.button !== 1)) return
    const link = e.target.closest('a[data-file]')
    if (!link) return
    const params = new URLSearchParams({
      os: link.dataset.os,
      file: link.dataset.file,
      page: link.dataset.page,
    })
    fetch('/events/download/?' + params, {
      cache: 'no-store',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
    }).catch(() => {})
  }
  document.addEventListener('click', log)
  document.addEventListener('auxclick', log)
})()
