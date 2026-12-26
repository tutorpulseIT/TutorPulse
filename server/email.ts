export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM && process.env.APP_URL)

export async function sendEmail(to: string, subject: string, text: string) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text }),
  })
  if (!response.ok) throw new Error(`Email provider returned ${response.status}.`)
}
