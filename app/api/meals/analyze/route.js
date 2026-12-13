import { route, bad } from '@/lib/auth';
import { cleanItems, totals } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Meal photo analysis using free-tier vision models.
// 1. Google Gemini (GEMINI_API_KEY), free key from aistudio.google.com
// 2. Groq (GROQ_API_KEY), free key from console.groq.com, used if Gemini is missing or fails
// The photo is only sent for analysis and is never stored.

const PROMPT = `You are a nutrition estimator inside a personal food log.
Given a photo of a meal and/or a short description, identify every distinct food and drink, estimate each portion from visual cues (plate size, utensils, typical servings), and estimate its nutrients using standard food composition values.
Account for likely cooking oil, butter, ghee, sauces and sugar in drinks. Recognise regional dishes (including Indian, Asian and other home cooking) by their usual recipes.
If the user's text gives quantities or details, trust it over the photo.
Give realistic single numbers, not ranges. Rough estimates are expected; keep notes brief.

Reply with JSON only, exactly in this shape:
{
  "is_food": true,            // false if there is no food or drink
  "title": "Short name for the whole meal",
  "items": [
    { "name": "Food name", "quantity": "Estimated portion, e.g. 2 rotis or 150 g",
      "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "fiber": 0, "sugar": 0, "sodium": 0 }
  ],
  "notes": "One or two short sentences on assumptions",
  "confidence": "low" | "medium" | "high"
}
Units: calories in kcal, sodium in milligrams, everything else in grams. Numbers only, no units in number fields.`;

const MOCK = {
  is_food: true,
  title: 'Dal, rice and salad (sample estimate)',
  items: [
    { name: 'Toor dal', quantity: '1 bowl (200 g)', calories: 230, protein: 12, carbs: 32, fat: 6, fiber: 7, sugar: 2, sodium: 480 },
    { name: 'Steamed rice', quantity: '1 cup (160 g)', calories: 210, protein: 4.3, carbs: 45, fat: 0.4, fiber: 0.6, sugar: 0.1, sodium: 2 },
    { name: 'Cucumber tomato salad', quantity: '1 small bowl', calories: 35, protein: 1.5, carbs: 7, fat: 0.3, fiber: 2, sugar: 4, sodium: 10 },
  ],
  notes: 'Sample result (MOCK_MEAL_ANALYSIS is on).',
  confidence: 'medium',
};

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

class ProviderError extends Error {}

function parseJson(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    throw new ProviderError('Could not read the analysis');
  }
}

async function callJson(url, init, name, timeoutMs) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new ProviderError(`${name} did not respond`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || res.statusText;
    if (res.status === 401 || res.status === 403) throw new ProviderError(`${name} key was rejected`);
    if (res.status === 429) throw new ProviderError(`${name} free limit reached for now`);
    throw new ProviderError(`${name} error (${res.status}): ${String(msg).slice(0, 160)}`);
  }
  return data;
}

async function gemini({ image, text }) {
  const key = process.env.GEMINI_API_KEY;
  const models = [process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean);
  const parts = [];
  if (image) parts.push({ inline_data: { mime_type: image.type, data: image.data } });
  parts.push({ text: text ? `What I ate (my description): ${text}` : 'Estimate the nutrition of this meal.' });
  const makeBody = (thinking) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: PROMPT }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        // Low thinking keeps answers to a few seconds instead of ~40 s on the free tier.
        ...(thinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
      },
    });
  let lastErr;
  for (const model of [...new Set(models)]) {
    for (const thinking of [true, false]) {
      try {
        const data = await callJson(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: makeBody(thinking) },
          'Gemini',
          30000, // after this, fall back to Groq
        );
        const out = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
        if (!out) throw new ProviderError('Gemini returned no answer');
        return parseJson(out);
      } catch (e) {
        lastErr = e;
        // Older models don't accept thinkingLevel: retry the same model without it.
        if (thinking && /\(400\).*hinking/.test(e.message)) continue;
        // Only try the next model name if this one doesn't exist.
        if (/\(404\)/.test(e.message)) break;
        throw e;
      }
    }
  }
  throw lastErr;
}

async function groq({ image, text }) {
  const content = [];
  if (image) content.push({ type: 'image_url', image_url: { url: `data:${image.type};base64,${image.data}` } });
  content.push({ type: 'text', text: text ? `What I ate (my description): ${text}` : 'Estimate the nutrition of this meal.' });
  const data = await callJson(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
        temperature: 0.2,
        max_completion_tokens: 2000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: PROMPT },
          { role: 'user', content },
        ],
      }),
    },
    'Groq',
    25000,
  );
  return parseJson(data?.choices?.[0]?.message?.content);
}

export const POST = route(async ({ body }) => {
  const text = String(body.description || '').trim().slice(0, 1000);
  let image = null;
  if (typeof body.image === 'string' && body.image) {
    const m = body.image.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!m || !TYPES.includes(m[1])) throw bad('Unsupported image');
    if (m[2].length > 5_000_000) throw bad('Image is too large');
    image = { type: m[1], data: m[2] };
  }
  if (!image && !text) throw bad('Add a photo or describe what you ate');

  const providers = [];
  if (process.env.GEMINI_API_KEY) providers.push(gemini);
  if (process.env.GROQ_API_KEY) providers.push(groq);

  let result;
  if (!providers.length) {
    if (process.env.MOCK_MEAL_ANALYSIS === '1') result = MOCK;
    else {
      throw Object.assign(
        new Error('Meal analysis is not set up: add a free GEMINI_API_KEY (or GROQ_API_KEY) in your Vercel environment variables. You can still add meals by hand.'),
        { status: 503 },
      );
    }
  } else {
    const errors = [];
    for (const p of providers) {
      try {
        result = await p({ image, text });
        break;
      } catch (e) {
        if (!(e instanceof ProviderError)) throw e;
        errors.push(e.message);
      }
    }
    if (!result) throw Object.assign(new Error(`Analysis failed: ${errors.join('; ')}. Try again or add it by hand.`), { status: 502 });
  }

  if (!result.is_food) throw bad('No food found in this photo. Try another angle or describe it.');
  const items = cleanItems(result.items);
  if (!items.length) throw bad('Could not pick out any foods. Try another angle or describe it.');
  const conf = ['low', 'medium', 'high'].includes(result.confidence) ? result.confidence : 'medium';
  return {
    title: String(result.title || 'Meal').slice(0, 200),
    items,
    totals: totals(items),
    notes: String(result.notes || '').slice(0, 1000),
    confidence: conf,
  };
});
