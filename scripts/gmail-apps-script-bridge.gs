/**
 * AI Vanguard — $0-Cost Google Apps Script Gmail Bridge (`scripts/gmail-apps-script-bridge.gs`)
 *
 * Zero-DNS, Zero-Cost Cloud Email Sender using your own Google Account:
 * 1. Open https://script.google.com -> Click "New project"
 * 2. Paste this entire file into `Code.gs`
 * 3. Replace `CHANGE_ME_SECRET` below with a random password (same as `GMAIL_BRIDGE_SECRET` in Vercel)
 * 4. Click "Deploy" -> "New deployment" -> Type: "Web app"
 *    - Execute as: "Me"
 *    - Who has access: "Anyone"
 * 5. Copy the Web App URL (`https://script.google.com/macros/s/.../exec`)
 *    and paste it into Vercel Environment Variables as `GMAIL_APPS_SCRIPT_URL`!
 */

var BRIDGE_SECRET = 'CHANGE_ME_SECRET';

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');

    if (BRIDGE_SECRET && BRIDGE_SECRET !== 'CHANGE_ME_SECRET') {
      if (payload.secret !== BRIDGE_SECRET) {
        return jsonOut({ ok: false, error: 'INVALID_BRIDGE_SECRET' });
      }
    }

    if (!payload.to || !payload.subject) {
      return jsonOut({ ok: false, error: 'MISSING_TO_OR_SUBJECT' });
    }

    GmailApp.sendEmail(payload.to, payload.subject, payload.text || '', {
      htmlBody: payload.html || undefined,
      name: payload.fromName || 'Samukeliso Mayabane · AI Vanguard',
      replyTo: payload.replyTo || Session.getActiveUser().getEmail(),
    });

    return jsonOut({
      ok: true,
      messageId: 'gas-' + new Date().getTime(),
      remainingDailyQuota: MailApp.getRemainingDailyQuota(),
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
