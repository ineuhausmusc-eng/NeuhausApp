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

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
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
    statusLine.focus()
  }
})
submit.disabled = false
