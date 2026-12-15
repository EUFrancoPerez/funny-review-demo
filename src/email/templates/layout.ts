const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]!);
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || 'there';
}

/** Table-based layout so Outlook and Gmail render it the same. `body` must already be escaped. */
export function renderLayout(options: { title: string; preheader: string; body: string }): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.title)}</title>
  </head>
  <body style="margin:0;background:#f6f1eb;font-family:Georgia,serif;color:#2b1d14;">
    <span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(options.preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;">
            <tr>
              <td style="padding:24px 32px;border-bottom:1px solid #eadfd3;font-size:22px;font-weight:bold;">Brewly</td>
            </tr>
            <tr>
              <td style="padding:24px 32px;font-size:15px;line-height:1.5;">
${options.body}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px;font-size:12px;color:#8a7767;">
                Brewly Coffee Co. · 410 SE Alder St, Portland, OR 97214<br />
                You are receiving this email because you have a Brewly subscription.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
