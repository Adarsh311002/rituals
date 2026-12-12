import Anthropic from '@anthropic-ai/sdk';
import { route, bad } from '@/lib/auth';
import { cleanItems, totals } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ITEM = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'quantity', 'calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'],
  properties: {
    name: { type: 'string', description: 'Food or drink name' },
    quantity: { type: 'string', description: 'Estimated portion, e.g. "2 rotis", "1 cup (240 ml)", "150 g"' },
    calories: { type: 'number', description: 'kcal' },
    protein: { type: 'number', description: 'grams' },
    carbs: { type: 'number', description: 'grams' },
    fat: { type: 'number', description: 'grams' },
    fiber: { type: 'number', description: 'grams' },
    sugar: { type: 'number', description: 'grams' },
    sodium: { type: 'number', description: 'milligrams' },
  },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['is_food', 'title', 'items', 'notes', 'confidence'],
  properties: {
    is_food: { type: 'boolean', description: 'false if the input shows no food or drink' },
    title: { type: 'string', description: 'Short name for the whole meal, e.g. "Paneer butter masala with rice"' },
    items: { type: 'array', items: ITEM },
    notes: { type: 'string', description: 'One or two short sentences on assumptions (portion size, oil, hidden ingredients)' },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
  },
};

const SYSTEM = `You are a nutrition estimator inside a personal food log.
Given a photo of a meal and/or a short description, identify every distinct food and drink, estimate each portion from visual cues (plate size, utensils, typical servings), and estimate its nutrients using standard food composition values.
Account for likely cooking oil, butter, ghee, sauces and sugar in drinks. Recognise regional dishes (including Indian, Asian and other home cooking) by their usual recipes.
If the user's text gives quantities or details, trust it over the photo.
Give realistic single numbers, not ranges. Rough estimates are expected; keep notes brief.
If there is no food or drink, set is_food to false and return an empty items list.`;

const MOCK = {
  is_food: true,
  title: 'Dal, rice and salad (sample estimate)',
  items: [
    { name: 'Toor dal', quantity: '1 bowl (200 g)', calories: 230, protein: 12, carbs: 32, fat: 6, fiber: 7, sugar: 2, sodium: 480 },
    { name: 'Steamed rice', quantity: '1 cup (160 g)', calories: 210, protein: 4.3, carbs: 45, fat: 0.4, fiber: 0.6, sugar: 0.1, sodium: 2 },
    { name: 'Cucumber tomato salad', quantity: '1 small bowl', calories: 35, protein: 1.5, carbs: 7, fat: 0.3, fiber: 2, sugar: 4, sodium: 10 },
  ],
  notes: 'Local mock result: set ANTHROPIC_API_KEY to analyse real photos.',
  confidence: 'medium',
};

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const POST = route(async ({ body }) => {
  const text = String(body.description || '').trim().slice(0, 1000);
  const image = typeof body.image === 'string' ? body.image : '';
  if (!image && !text) throw bad('Add a photo or describe what you ate');

  let result;
  if (!process.env.ANTHROPIC_API_KEY && process.env.MOCK_MEAL_ANALYSIS === '1') {
    result = MOCK;
  } else {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw Object.assign(new Error('Meal analysis is not set up: add ANTHROPIC_API_KEY in your Vercel environment variables.'), { status: 503 });
    }
    const content = [];
    if (image) {
      const m = image.match(/^data:(image\/[a-z]+);base64,(.+)$/);
      if (!m || !TYPES.includes(m[1])) throw bad('Unsupported image');
      if (m[2].length > 5_000_000) throw bad('Image is too large');
      content.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
    }
    content.push({
      type: 'text',
      text: text ? `What I ate (my description): ${text}` : 'Estimate the nutrition of this meal.',
    });

    const client = new Anthropic();
    let response;
    try {
      response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{ role: 'user', content }],
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error('The Anthropic API key is invalid.');
      if (e instanceof Anthropic.RateLimitError) throw new Error('Too many requests right now, try again in a minute.');
      if (e instanceof Anthropic.BadRequestError) throw bad('The photo could not be analysed: ' + e.message);
      if (e instanceof Anthropic.APIError) throw new Error(`Analysis service error (${e.status}). Try again.`);
      throw e;
    }
    if (response.stop_reason === 'refusal') throw bad('This photo could not be analysed.');
    if (response.stop_reason === 'max_tokens') throw new Error('The analysis was cut off. Try again.');
    const block = response.content.find((b) => b.type === 'text');
    try {
      result = JSON.parse(block?.text || '');
    } catch {
      throw new Error('Could not read the analysis. Try again.');
    }
  }

  if (!result.is_food) throw bad('No food found in this photo. Try another angle or describe it.');
  const items = cleanItems(result.items);
  return {
    title: String(result.title || 'Meal').slice(0, 200),
    items,
    totals: totals(items),
    notes: String(result.notes || '').slice(0, 1000),
    confidence: result.confidence,
  };
});
