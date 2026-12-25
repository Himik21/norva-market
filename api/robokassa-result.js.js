import crypto from 'crypto';

const FB_BASE = "https://norva-f1198-default-rtdb.firebaseio.com";


async function sendMaxAlert(text) {
  const token = process.env.MAX_BOT_TOKEN;
  const targetId = process.env.MAX_CHAT_ID;
  if (!token || !targetId) return;
  const isChat = String(targetId).startsWith('-');
  const q = isChat ? `chat_id=${encodeURIComponent(targetId)}` : `user_id=${encodeURIComponent(targetId)}`;
  const url = ['https:/', 'platform-api.max.ru', 'messages'].join('/') + '?' + q;
  await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, format: 'html', notify: true })
  }).catch(() => {});
}

export default async function handler(req, res) {
  try {
    const params = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const outSum = String(params.OutSum || '');
    const invId = String(params.InvId || '');
    const sig = String(params.SignatureValue || '').toLowerCase();

    if (!outSum || !invId || !sig) {
      return res.status(400).send('bad params');
    }

    const pass2 = process.env.ROBOKASSA_PASS2;
    const shpKeys = Object.keys(params)
      .filter(k => k.startsWith('Shp_'))
      .sort();
    const shpTail = shpKeys.map(k => `${k}=${params[k]}`).join(':');

    const baseStr = shpTail
      ? `${outSum}:${invId}:${pass2}:${shpTail}`
      : `${outSum}:${invId}:${pass2}`;

    const expectedSig = crypto.createHash('md5').update(baseStr).digest('hex').toLowerCase();
    if (sig !== expectedSig) {
      return res.status(403).send('bad sign');
    }

    const orderId = String(params.Shp_orderId || '').trim();
    const email = String(params.Shp_email || '').trim().toLowerCase();

    let adTitle = 'Открытие контакта';
    try {
      const stRes = await fetch(`${FB_BASE}/norva_state.json`);
      const st = await stRes.json();
      const all = [
        ...(Array.isArray(st?.services) ? st.services : Object.values(st?.services || {})),
        ...(Array.isArray(st?.orders) ? st.orders : Object.values(st?.orders || {}))
      ].filter(Boolean);
      const found = all.find(x => String(x.id) === orderId);
      if (found && found.title) adTitle = found.title;
    } catch (e) {}

    const payRec = {
      id: invId,
      orderId,
      title: adTitle,
      amount: Number(outSum) || 50,
      date: new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }),
      email,
      status: 'Оплачено'
    };

    await fetch(`${FB_BASE}/norva_state/payments/${encodeURIComponent(invId)}.json?auth=${process.env.FIREBASE_SECRET}`, {

      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payRec)
    });

    await sendMaxAlert(
      `💰 <b>Новая оплата на NØRVA!</b>\n` +
      `Сумма: <b>${payRec.amount} ₽</b>\n` +
      `Объявление: ${adTitle}\n` +
      `Покупатель: ${email || 'не указан'}\n` +
      `Чек №: ${invId}`
    );

    return res.status(200).send(`OK${invId}`);
  } catch (e) {
    return res.status(500).send(e.message);
  }
}
