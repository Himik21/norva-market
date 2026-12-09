import crypto from "crypto";

const rateMap = new Map();
const MAX_ATTEMPTS = 5;
const CODE_TTL_MS = 10 * 60 * 1000;
const BLOCK_MS = 60 * 60 * 1000;

function signPayload(obj, secret) {
  const data = Buffer.from(JSON.stringify(obj)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifyPayload(token, secret) {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const secret = process.env.AUTH_SECRET || "norva_fallback_secret_2026";
  const privateKey = process.env.EMAILJS_PRIVATE_KEY;
  const { action, email, code, token } = req.body || {};
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanEmail || !cleanEmail.includes("@")) {
    return res.status(400).json({ error: "Введите корректный адрес электронной почты." });
  }

  const now = Date.now();
  const key = `auth:${cleanEmail}`;
  let record = rateMap.get(key) || { count: 0, blockedUntil: 0, resetAt: now + BLOCK_MS };

  if (now > record.resetAt && now > record.blockedUntil) {
    record = { count: 0, blockedUntil: 0, resetAt: now + BLOCK_MS };
  }

  if (record.blockedUntil > now) {
    const minsLeft = Math.ceil((record.blockedUntil - now) / 60000);
    return res.status(429).json({
      error: `Превышен лимит попыток (5 раз). Попробуйте снова через ${minsLeft} мин.`
    });
  }

  if (action === "send") {
    if (record.count >= MAX_ATTEMPTS) {
      record.blockedUntil = now + BLOCK_MS;
      rateMap.set(key, record);
      return res.status(429).json({
        error: "Превышен лимит попыток (5 раз). Извините, приходите через 1 час."
      });
    }

    record.count += 1;
    rateMap.set(key, record);

    const generatedCode = String(crypto.randomInt(100000, 1000000));
    const exp = now + CODE_TTL_MS;
    const timeStr = new Date(exp + 8 * 3600 * 1000).toISOString().slice(11, 16);

       const emailRes = await fetch("https://api.emailjs." + "com/api/v1.0/email/send", {

      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: "service_tve1hgn",
        template_id: "template_wvracay",
        user_id: "cv5yI1ZkPrDs72XT5",
        accessToken: privateKey,
        template_params: {
          email: cleanEmail,
          passcode: generatedCode,
          time: timeStr
        }
      })
    });

    if (!emailRes.ok) {
      return res.status(502).json({ error: "Не удалось отправить письмо. Попробуйте позже." });
    }

    const signedToken = signPayload(
      { email: cleanEmail, code: generatedCode, exp, tries: 0 },
      secret
    );

    return res.status(200).json({ ok: true, token: signedToken });
  }

  if (action === "verify") {
    const payload = verifyPayload(token, secret);
    if (!payload || payload.email !== cleanEmail) {
      return res.status(400).json({ error: "Сессия кода недействительна. Запросите новый код." });
    }

    if (now > payload.exp) {
      return res.status(400).json({ error: "Время действия кода (10 минут) истекло. Запросите новый код." });
    }

    if (String(code || "").trim() !== payload.code) {
      const nextTries = (payload.tries || 0) + 1;
      record.count += 1;

      if (nextTries >= MAX_ATTEMPTS || record.count >= MAX_ATTEMPTS) {
        record.blockedUntil = now + BLOCK_MS;
        rateMap.set(key, record);
        return res.status(429).json({
          error: "Вы исчерпали 5 попыток. Извините, приходите через 1 час.",
          locked: true
        });
      }

      rateMap.set(key, record);
      const nextToken = signPayload({ ...payload, tries: nextTries }, secret);
      const left = MAX_ATTEMPTS - nextTries;
      return res.status(400).json({
        error: `Неверный код. Осталось попыток: ${left}.`,
        token: nextToken
      });
    }

    rateMap.delete(key);
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: "Неизвестное действие" });
}
