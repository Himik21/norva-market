import crypto from 'crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { paymentId } = req.body || {};
    if (!paymentId) return res.status(400).json({ error: 'No paymentId' });

    const merchantLogin = process.env.ROBOKASSA_LOGIN;
    const pass2 = process.env.ROBOKASSA_PASS2;

    const signStr = `${merchantLogin}:${paymentId}:${pass2}`;
    const signature = crypto.createHash('md5').update(signStr).digest('hex');

    const opStateUrl = 'https://' + 'auth.robokassa.ru/Merchant/WebService/Service.asmx/OpStateExt?';
    const url = `${opStateUrl}MerchantLogin=${encodeURIComponent(merchantLogin)}&InvoiceID=${encodeURIComponent(paymentId)}&Signature=${signature}`;

    const response = await fetch(url);
    const xml = await response.text();

    const stateMatch = xml.match(/<State>[\s\S]*?<Code>(\d+)<\/Code>/);
    const stateCode = stateMatch ? stateMatch[1] : '';
    const isPaid = stateCode === '100';

    const orderMatch = xml.match(/<Name>Shp_orderId<\/Name>\s*<Value>([^<]*)<\/Value>/);
    const orderId = orderMatch ? orderMatch[1] : '';

    const emailMatch = xml.match(/<Name>Shp_email<\/Name>\s*<Value>([^<]*)<\/Value>/);
    const email = emailMatch ? emailMatch[1] : '';

    return res.status(200).json({
      paid: isPaid,
      status: isPaid ? 'succeeded' : 'pending',
      orderId,
      email
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
