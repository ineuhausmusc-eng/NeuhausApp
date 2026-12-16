const form = document.querySelector('#request')
const submit = form.querySelector('button')
const statusLine = document.querySelector('#status')
const privacy = document.querySelector('#delivery')
function openPrivacy() {
  if (location.hash === '#delivery') privacy.open = true
}
openPrivacy()
window.addEventListener('hashchange', openPrivacy)
document.querySelector('a[href="#delivery"]').addEventListener('click', () => { privacy.open = true })

// Render only on the delivery form. Keep support reachable if a browser blocks verification.
const check = document.querySelector('#check')
let widget
const unavailable = () => {
  statusLine.textContent = 'The security check didn’t load. Reload this page or email support@neuhausapps.com for help.'
}
const script = document.createElement('script')
script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
script.onerror = unavailable
script.onload = () => {
  window.turnstile.ready(() => {
    widget = window.turnstile.render(check, {
      sitekey: check.dataset.sitekey,
      action: 'skills_pack',
      size: check.clientWidth < 310 ? 'compact' : 'flexible',
      theme: 'dark',
      'error-callback': () => { unavailable(); return true },
      'expired-callback': () => window.turnstile.reset(widget)
    })
  })
}
document.head.append(script)

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  if (widget === undefined || !window.turnstile.getResponse(widget)) {
    statusLine.textContent = 'Complete the security check below the form, then try again. If it doesn’t load, email support@neuhausapps.com.'
    statusLine.focus()
    return
  }
  submit.disabled = true
  statusLine.textContent = 'Sending your confirmation link…'
  const tips = form.elements.updates.checked
  try {
    const response = await fetch('https://neuhaus-skills.ineuhaus-musc.workers.dev/request', {
      method: 'POST',
      body: new URLSearchParams(new FormData(form)),
      credentials: 'omit',
      signal: AbortSignal.timeout(25000)
    })
    const data = await response.json()
    if (!data.message) throw new Error('Missing delivery status')
    statusLine.textContent = data.message
    if (response.ok) {
      form.reset()
      statusLine.textContent += tips
        ? ' Confirm in that email to receive both the pack and future tips.'
        : ' This request is for the pack only.'
    }
  } catch {
    statusLine.textContent = 'We couldn’t verify delivery. Check your inbox before retrying, or contact support@neuhausapps.com.'
  } finally {
    submit.disabled = false
    window.turnstile.reset(widget)
    statusLine.focus()
  }
})
submit.disabled = false
