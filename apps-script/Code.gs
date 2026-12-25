// Gives the board your Google Calendar. Runs as you, read only.
// It answers only requests that carry the key made by newKey().

/** Run this once, and again whenever you want to lock out every device. The key is in the log. */
function newKey() {
  const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')
  PropertiesService.getScriptProperties().setProperty('KEY', key)
  Calendar.CalendarList.list({ maxResults: 1 }) // Makes Google ask for permission now.
  console.log('Your key: ' + key)
}

function doPost(e) {
  let out
  try {
    const want = PropertiesService.getScriptProperties().getProperty('KEY')
    const got = JSON.parse(e.postData.contents).key
    out = want && got === want ? read() : { error: 'key' }
  } catch (err) {
    console.error(err)
    out = { error: 'failed' }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON)
}

function read() {
  const day = 864e5, now = Date.now()
  const from = new Date(now - 7 * day), to = new Date(now + 91 * day)
  const cals = pages((pageToken) => Calendar.CalendarList.list({ maxResults: 250, pageToken }))
  return {
    cals: cals.map((c) => {
      const cal = { id: c.id, name: c.summaryOverride || c.summary || c.id }
      try {
        cal.events = pages((pageToken) => Calendar.Events.list(c.id, {
          timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: true, maxResults: 2500, pageToken,
        })).map(slim)
      } catch (err) {
        console.error(c.id, err)
        cal.bad = true // The board keeps what it last had for this one.
      }
      return cal
    }),
  }
}

function pages(get) {
  let all = [], token
  do {
    const r = get(token)
    all = all.concat(r.items || [])
    token = r.nextPageToken
  } while (token)
  return all
}

function slim(e) {
  const video = ((e.conferenceData && e.conferenceData.entryPoints) || []).find((p) => p.entryPointType === 'video')
  return {
    id: e.id, summary: e.summary, start: e.start, end: e.end, status: e.status, eventType: e.eventType,
    transparency: e.transparency, location: e.location, htmlLink: e.htmlLink,
    join: e.hangoutLink || (video && video.uri),
    declined: (e.attendees || []).some((a) => a.self && a.responseStatus === 'declined'),
  }
}
