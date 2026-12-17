// Only published skill IDs are linkable. Never copy referral parameters or delivery links.
(() => {
  const examples = new Map()
  for (const link of document.querySelectorAll('.example-link')) {
    const item = link.closest('li')
    const details = item.querySelector('details')
    if (!details || link.hash !== '#' + item.id) continue
    examples.set(link.hash, details)
    const url = 'https://neuhausapps.com/skills/' + link.hash
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'copy-example'
    copy.textContent = 'Copy link'
    copy.setAttribute('aria-label', 'Copy link to ' + link.textContent.trim())
    const status = document.createElement('div')
    status.className = 'copy-status'
    status.setAttribute('role', 'status')
    let reset
    copy.addEventListener('click', async () => {
      clearTimeout(reset)
      status.replaceChildren()
      try {
        await navigator.clipboard.writeText(url)
        copy.textContent = 'Copied ✓'
        status.textContent = 'Example link copied.'
        reset = setTimeout(() => {
          copy.textContent = 'Copy link'
          status.textContent = ''
        }, 2400)
      } catch {
        const input = document.createElement('input')
        input.readOnly = true
        input.value = url
        input.setAttribute('aria-label', 'Public example link')
        status.replaceChildren('Select and copy the public link', input)
        input.focus()
        input.select()
      }
    })
    details.before(copy)
    details.after(status)
    link.addEventListener('click', e => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) details.open = true
    })
  }

  function reveal() {
    const details = examples.get(location.hash)
    if (!details) return
    details.open = true
    details.closest('li').scrollIntoView({ block: 'start' })
  }
  window.addEventListener('hashchange', reveal)
  reveal()
})()
