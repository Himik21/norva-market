export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { paymentId } = req.body || {};
    if (!paymentId) return res.status(400).json({ error: 'No paymentId' });

    const auth = Buffer.from(`${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`).toString('base64');
    const url = 'https://' + 'api.yookassa.ru/v3/payments/' + encodeURIComponent(paymentId);

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json'
      }
    });

    const data = await response.json();
    return res.status(response.status).json({
      paid: data.status === 'succeeded',
      status: data.status,
      orderId: data.metadata?.orderId || ''
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
