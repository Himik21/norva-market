export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const token = process.env.MAX_BOT_TOKEN;
    const targetId = process.env.MAX_CHAT_ID;
    if (!token || !targetId) {
      return res.status(200).json({ ok: false, skipped: 'MAX env vars not set' });
    }

    const { text } = req.body || {};
    if (!text) return res.status(400).json({ error: 'No text' });

    const isChat = String(targetId).startsWith('-');
    const queryParam = isChat
      ? `chat_id=${encodeURIComponent(targetId)}`
      : `user_id=${encodeURIComponent(targetId)}`;

    const url = ['https:/', 'platform-api.max.ru', 'messages'].join('/') + '?' + queryParam;

    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        text: String(text).slice(0, 3900),
        format: 'html',
        notify: true
      })
    });

    const data = await r.json().catch(() => ({}));
    return res.status(200).json({ ok: r.ok, data });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
