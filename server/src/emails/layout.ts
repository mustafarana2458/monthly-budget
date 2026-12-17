// Shared look for every Paisa email: logo, rounded white card, emerald button, small footer.
// Built with tables and inline styles because that is what email apps understand.
// Edit the wording in templates/*.ts; you rarely need to touch this file.

export interface Brand {
  appUrl: string
  appName: string
}

export interface EmailParts {
  /** Shown in the inbox list next to the subject. */
  preheader: string
  heading: string
  /** Paragraphs above the button. Plain text; **bold** is allowed. */
  intro: string[]
  button?: { label: string; url: string }
  /** Optional bullet list (emoji + title + text), shown under the button. */
  list?: { icon: string; title: string; text: string }[]
  /** Small grey paragraphs at the end of the card. */
  outro?: string[]
}

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

const ACCENT = '#059669'
const ACCENT_DARK = '#047857'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** Escapes the text, then turns **x** into bold. */
const rich = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong style="color:#0f172a">$1</strong>')
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1')

export function renderLayout(brand: Brand, subject: string, p: EmailParts): RenderedEmail {
  const logo = `${brand.appUrl}/pwa-192x192.png`
  const para = (s: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#334155">${rich(s)}</p>`
  const small = (s: string) => `<p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#64748b">${rich(s)}</p>`

  const button = p.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
        <tr><td align="center" bgcolor="${ACCENT}" style="border-radius:14px;background:linear-gradient(135deg,${ACCENT},${ACCENT_DARK})">
          <a href="${esc(p.button.url)}" target="_blank"
             style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:14px">
            ${esc(p.button.label)}
          </a>
        </td></tr>
      </table>
      <p style="margin:0 0 20px;font-size:12px;line-height:1.5;color:#94a3b8;word-break:break-all">
        Button not working? Copy this link into your browser:<br>
        <a href="${esc(p.button.url)}" style="color:${ACCENT}">${esc(p.button.url)}</a>
      </p>`
    : ''

  const list = p.list?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">
        ${p.list
          .map(
            (i) => `<tr>
              <td width="44" valign="top" style="padding:8px 0">
                <div style="width:36px;height:36px;line-height:36px;text-align:center;font-size:18px;background:#ecfdf5;border-radius:10px">${esc(i.icon)}</div>
              </td>
              <td valign="top" style="padding:8px 0 8px 10px">
                <div style="font-size:15px;font-weight:700;color:#0f172a">${esc(i.title)}</div>
                <div style="font-size:14px;line-height:1.5;color:#64748b">${rich(i.text)}</div>
              </td>
            </tr>`,
          )
          .join('')}
      </table>`
    : ''

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<style>
  @media (max-width:520px){ .card{padding:28px 22px !important} .h1{font-size:22px !important} }
  a{color:${ACCENT}}
</style>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(p.preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f5f9">
  <tr><td align="center" style="padding:32px 14px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
      <tr><td align="center" style="padding:0 0 20px">
        <a href="${esc(brand.appUrl)}" style="text-decoration:none">
          <img src="${logo}" width="52" height="52" alt="${esc(brand.appName)}" style="display:block;border:0;border-radius:14px">
        </a>
      </td></tr>
      <tr><td class="card" style="background:#ffffff;border-radius:24px;padding:36px 34px;box-shadow:0 1px 3px rgba(15,23,42,.06),0 12px 32px rgba(15,23,42,.06);border-top:4px solid ${ACCENT}">
        <h1 class="h1" style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:800;color:#0f172a">${esc(p.heading)}</h1>
        ${p.intro.map(para).join('')}
        ${button}
        ${list}
        ${(p.outro ?? []).map(small).join('')}
      </td></tr>
      <tr><td align="center" style="padding:22px 10px 0;font-size:12px;line-height:1.6;color:#94a3b8">
        ${esc(brand.appName)} · Your monthly budget, made simple<br>
        <a href="${esc(brand.appUrl)}" style="color:#94a3b8">${esc(brand.appUrl.replace(/^https?:\/\//, ''))}</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`

  const text = [
    p.heading,
    '',
    ...p.intro.map(plain).flatMap((s) => [s, '']),
    ...(p.button ? [`${p.button.label}: ${p.button.url}`, ''] : []),
    ...(p.list ?? []).map((i) => `- ${i.title}: ${plain(i.text)}`),
    ...(p.list?.length ? [''] : []),
    ...(p.outro ?? []).map(plain).flatMap((s) => [s, '']),
    `— ${brand.appName} · ${brand.appUrl}`,
  ].join('\n')

  return { subject, html, text }
}
