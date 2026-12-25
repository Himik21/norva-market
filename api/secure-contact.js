const FB_BASE = "https://firebaseio.com";

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const fbSecret = process.env.FIREBASE_SECRET;
  if (!fbSecret) return res.status(500).json({ error: 'No FIREBASE_SECRET' });

  const { action, adId, contact, authorEmail, buyerEmail } = req.body || {};
  const cleanId = String(adId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) return res.status(400).json({ error: 'Bad adId' });

  // 1. Сохранение контакта в закрытую ветку при публикации/редактировании
  if (action === 'save') {
    if (!contact) return res.status(400).json({ error: 'No contact' });
    await fetch(`${FB_BASE}/norva_contacts/${cleanId}.json?auth=${fbSecret}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contact: String(contact).trim(),
        authorEmail: String(authorEmail || '').trim().toLowerCase()
      })
    });
    return res.status(200).json({ ok: true });
  }

  // 2. Выдача контакта ТОЛЬКО автору или тому, кто реально оплатил 50 ₽
  if (action === 'get') {
    const me = String(buyerEmail || '').trim().toLowerCase();
    if (!me) return res.status(403).json({ error: 'Нужна авторизация' });

    const cRes = await fetch(`${FB_BASE}/norva_contacts/${cleanId}.json?auth=${fbSecret}`);
    const cData = await cRes.json();
    if (!cData || !cData.contact) return res.status(404).json({ error: 'Контакт не найден' });

    if (cData.authorEmail && cData.authorEmail === me) {
      return res.status(200).json({ ok: true, contact: cData.contact });
    }

    const pRes = await fetch(`${FB_BASE}/norva_state/payments.json?auth=${fbSecret}`);
    const pRaw = (await pRes.json()) || {};
    const payments = Array.isArray(pRaw) ? pRaw : Object.values(pRaw);
    const hasPaid = payments.some(p =>
      p &&
      String(p.orderId) === cleanId &&
      String(p.email || '').trim().toLowerCase() === me &&
      p.status === 'Оплачено'
    );

    if (!hasPaid) {
      return res.status(403).json({ error: 'Доступ не оплачен' });
    }

    return res.status(200).json({ ok: true, contact: cData.contact });
  }

  return res.status(400).json({ error: 'Unknown action' });
}
