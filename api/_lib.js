// Shared helpers (files starting with _ are not exposed as routes on Vercel)
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
// Models can be changed with env variables if Groq retires one (no code edit needed)
const TEXT_MODEL = process.env.GROQ_TEXT_MODEL || 'openai/gpt-oss-120b';
const VISION_MODEL = process.env.GROQ_VISION_MODEL || 'qwen/qwen3.6-27b';
const LANGS = { en: 'English', te: 'Telugu', hi: 'Hindi' };

const RATE_LIMIT = 10;
const WINDOW_MS = 60_000;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > RATE_LIMIT;
}

function getIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}

async function groq(body) {
  const r = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.GROQ_API_KEY
    },
    body: JSON.stringify(body)
  });
  const data = await r.json();
  if (!r.ok || data.error) {
    const err = new Error(data.error?.message || 'Upstream error');
    err.status = r.status;
    throw err;
  }
  return data.choices?.[0]?.message?.content || '';
}

async function extractImageText(imageB64) {
  return groq({
    model: VISION_MODEL,
    max_tokens: 1500,
    messages: [{
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + imageB64 } },
        { type: 'text', text: 'Extract ALL visible text from this screenshot exactly as written. Output only the extracted text, nothing else.' }
      ]
    }]
  });
}

module.exports = { TEXT_MODEL, LANGS, rateLimited, getIp, groq, extractImageText };
