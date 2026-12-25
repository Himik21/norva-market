export default async function handler(req, res) {
  const token = process.env.MAX_BOT_TOKEN;
  const baseUrl = ['https:/', 'platform-api.max.ru'].join('/');

  if (req.method === 'GET') {
    const r = await fetch(`${baseUrl}/updates`, {
      headers: { 'Authorization': token }
    });
    const data = await r.json();
    return res.status(200).json(data);
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const targetId = process.env.MAX_CHAT_ID;
    const { text } = req.body || {};
    const isChat = String(targetId).startsWith('-');
    const q = isChat ? `chat_id=${encodeURIComponent(targetId)}` : `user_id=${encodeURIComponent(targetId)}`;
    const r = await fetch(`${baseUrl}/messages?${q}`, {
      method: 'POST',
      headers: { 'Authorization': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: String(text).slice(0, 3900), format: 'html', notify: true })
    });
    return res.status(200).json({ ok: r.ok });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
