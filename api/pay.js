import crypto from 'crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { amount, description, orderId } = req.body || {};

    const merchantLogin = process.env.ROBOKASSA_LOGIN;
    const pass1 = process.env.ROBOKASSA_PASS1;
    const isTest = process.env.ROBOKASSA_TEST === '1' ? '1' : '0';

    const outSum = Number(amount).toFixed(2);
    const invId = Math.floor(100000 + Math.random() * 899999999);
    const shpOrderId = String(orderId || '');

    const signStr = shpOrderId
      ? `${merchantLogin}:${outSum}:${invId}:${pass1}:Shp_orderId=${shpOrderId}`
      : `${merchantLogin}:${outSum}:${invId}:${pass1}`;

    const signature = crypto.createHash('md5').update(signStr).digest('hex');

    const params = new URLSearchParams({
      MerchantLogin: merchantLogin,
      OutSum: outSum,
      InvId: String(invId),
      Description: description || 'Доступ к контактам заявки',
      SignatureValue: signature,
      Culture: 'ru'
    });

    if (shpOrderId) params.append('Shp_orderId', shpOrderId);
    if (isTest === '1') params.append('IsTest', '1');

    const gateway = 'https://' + 'auth.robokassa.ru/Merchant/Index.aspx?';
    const paymentUrl = gateway + params.toString();

    return res.status(200).json({
      id: String(invId),
      status: 'pending',
      confirmation: {
        type: 'redirect',
        confirmation_url: paymentUrl
      },
      metadata: { orderId: shpOrderId }
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
