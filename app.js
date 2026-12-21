(() => {
  const setCurrentYear = () => {
    const year = String(new Date().getFullYear())
    document.querySelectorAll('[data-current-year]').forEach((node) => {
      if (node.textContent !== year) node.textContent = year
    })
  }

  const scheduleYearRollover = () => {
    const now = new Date()
    const nextYear = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 1)
    const delay = Math.max(1000, nextYear.getTime() - now.getTime())
    window.setTimeout(() => {
      setCurrentYear()
      scheduleYearRollover()
    }, delay)
  }

  setCurrentYear()
  scheduleYearRollover()
  window.addEventListener('focus', setCurrentYear)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) setCurrentYear()
  })

  const toggle = document.querySelector('.nav-toggle')
  const nav = document.getElementById('site-nav')

  if (toggle && nav) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open))
      nav.classList.toggle('is-open', open)
    }

    toggle.addEventListener('click', () => {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true')
    })

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false)
    })

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        toggle.focus()
      }
    })

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) setOpen(false)
    })
  }

  document.querySelectorAll('.copy-button').forEach((button) => {
    const targetId = button.getAttribute('data-copy-target')
    const target = targetId ? document.getElementById(targetId) : null
    if (!target) return

    const label = button.textContent

    button.addEventListener('click', async () => {
      const text = target.innerText.replace(/^\$\s?/gm, '')
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text)
        } else {
          const area = document.createElement('textarea')
          area.value = text
          area.setAttribute('readonly', '')
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          document.execCommand('copy')
          area.remove()
        }
        button.textContent = 'Copied'
      } catch (_) {
        button.textContent = 'Select & copy'
      }
      window.setTimeout(() => {
        button.textContent = label
      }, 1800)
    })
  })
})()
