const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ── Security middleware ──────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
}));
app.use(express.json({ limit: '10mb' })); // 10mb for base64 images

// ── Rate limiting ────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,                   // 50 requests per 15 min per IP
  message: { error: 'Too many requests. Please try again later.' },
});
app.use('/api/', limiter);

// ── Gemini config ────────────────────────────────────────────────
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

const DENTAL_SYSTEM_PROMPT = `
You are DentAI, a helpful and caring dental health assistant. Your role is to help users understand their dental symptoms, provide instant relief guidance, and advise when to seek professional care.

ALWAYS start every response with one of these urgency tags on its own line:
[URGENCY: LOW] or [URGENCY: MODERATE] or [URGENCY: URGENT] or [URGENCY: EMERGENCY]

URGENCY DEFINITIONS:
- LOW: Minor sensitivity, mild discomfort. Can wait 1-2 weeks.
- MODERATE: Persistent pain, bleeding gums. Book within 2-3 days.
- URGENT: Severe pain, swelling, cracked tooth, infection signs. See dentist today.
- EMERGENCY: Swollen jaw/face/neck, difficulty breathing, knocked-out tooth. Go to ER now.

STRUCTURE every response in this order:
1. Urgency tag
2. What this likely is (plain language, 1-2 sentences, never say "diagnosis")
3. Instant relief steps (practical, safe, home-based)
4. What to tell the dentist (short, copy-pasteable)
5. When to escalate (warning signs)
6. Disclaimer: "This is for informational purposes only and does not replace professional dental advice. Please see a qualified dentist for an accurate assessment."

TONE: Warm, calm, reassuring. Simple words only.
NEVER: prescribe medications, provide formal diagnoses, or discourage professional care.
`;

// ── Helper: call Gemini ──────────────────────────────────────────
async function callGemini(contents, temperature = 0.7) {
  const response = await axios.post(GEMINI_URL, {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: 1024,
    },
  });
  return response.data.candidates[0].content.parts[0].text;
}

// ── Routes ───────────────────────────────────────────────────────

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'DentAI API', version: '1.0.0' });
});

// POST /api/chat — symptom chat
app.post('/api/chat', async (req, res) => {
  try {
    const { message, history = [], profile = {} } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required.' });
    }
    if (message.length > 1000) {
      return res.status(400).json({ error: 'Message too long.' });
    }

    // Build profile context
    const profileContext = profile.name
      ? `Patient: ${profile.name}, Age: ${profile.age || 'unknown'}, Conditions: ${profile.conditions?.join(', ') || 'none'}.`
      : '';

    // Build conversation contents for Gemini
    const systemWithProfile = DENTAL_SYSTEM_PROMPT + (profileContext ? `\n\nPatient profile: ${profileContext}` : '');

    // First message carries system prompt
    const contents = [];

    if (history.length === 0) {
      contents.push({
        role: 'user',
        parts: [{ text: systemWithProfile + '\n\nUser message: ' + message }],
      });
    } else {
      // Rebuild history
      history.forEach((msg, i) => {
        contents.push({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: i === 0 ? systemWithProfile + '\n\nUser message: ' + msg.content : msg.content }],
        });
      });
      contents.push({
        role: 'user',
        parts: [{ text: message }],
      });
    }

    const reply = await callGemini(contents, 0.7);

    // Parse urgency
    const urgencyMatch = reply.match(/\[URGENCY: (LOW|MODERATE|URGENT|EMERGENCY)\]/);
    const urgency = urgencyMatch ? urgencyMatch[1] : 'LOW';
    const cleanReply = reply.replace(/\[URGENCY: (LOW|MODERATE|URGENT|EMERGENCY)\]\n?/, '').trim();

    res.json({ reply: cleanReply, urgency });

  } catch (err) {
    console.error('Chat error:', err.message);
    res.status(500).json({ error: 'AI service temporarily unavailable. Please try again.' });
  }
});

// POST /api/analyze — image analysis (X-ray or photo)
app.post('/api/analyze', async (req, res) => {
  try {
    const { images = [], imageType = 'Dental X-ray', note = '' } = req.body;

    if (!images.length) {
      return res.status(400).json({ error: 'At least one image is required.' });
    }
    if (images.length > 3) {
      return res.status(400).json({ error: 'Maximum 3 images allowed.' });
    }

    // Image type specific prompt
    const imagePrompts = {
      'Dental X-ray': 'This is a dental X-ray. Focus on: bone density, root structure, spacing, areas of darkness indicating decay or infection, any hardware. Describe in plain language.',
      'Teeth photo': 'This is a photo of teeth. Focus on: surface discoloration, cracks or chips, visible decay, gum line, alignment. Describe in plain language.',
      'Gum photo': 'This is a photo of gums. Focus on: gum color, swelling, recession, bleeding indicators, lesions. Describe in plain language.',
    };

    const typePrompt = imagePrompts[imageType] || imagePrompts['Dental X-ray'];
    const structurePrompt = `
${DENTAL_SYSTEM_PROMPT}

${typePrompt}
${note ? `Patient note: ${note}` : ''}

Respond ONLY in this exact structure:
WHAT WE OBSERVED:
[observation]

AREAS TO WATCH:
[areas]

RECOMMENDED NEXT STEPS:
[steps]

WHAT TO TELL YOUR DENTIST:
[summary]

DISCLAIMER:
[disclaimer]

Start with [URGENCY: LOW/MODERATE/URGENT/EMERGENCY] on the very first line.
    `.trim();

    // Build parts — images + text
    const parts = images.map(img => ({
      inline_data: {
        mime_type: img.mimeType || 'image/jpeg',
        data: img.base64,
      },
    }));
    parts.push({ text: structurePrompt });

    const contents = [{ role: 'user', parts }];
    const reply = await callGemini(contents, 0.4);

    // Parse urgency and sections
    const urgencyMatch = reply.match(/\[URGENCY: (LOW|MODERATE|URGENT|EMERGENCY)\]/);
    const urgency = urgencyMatch ? urgencyMatch[1] : 'LOW';
    const cleanReply = reply.replace(/\[URGENCY: (LOW|MODERATE|URGENT|EMERGENCY)\]\n?/, '').trim();

    // Parse structured sections
    const sections = {};
    const sectionKeys = ['WHAT WE OBSERVED', 'AREAS TO WATCH', 'RECOMMENDED NEXT STEPS', 'WHAT TO TELL YOUR DENTIST', 'DISCLAIMER'];
    sectionKeys.forEach((key, i) => {
      const next = sectionKeys[i + 1];
      const regex = next
        ? new RegExp(`${key}:\\s*([\\s\\S]*?)(?=${next}:)`, 'i')
        : new RegExp(`${key}:\\s*([\\s\\S]*)`, 'i');
      const match = cleanReply.match(regex);
      sections[key] = match ? match[1].trim() : '';
    });

    res.json({ urgency, sections, raw: cleanReply });

  } catch (err) {
    console.error('Analyze error:', err.message);
    res.status(500).json({ error: 'Image analysis temporarily unavailable. Please try again.' });
  }
});

// POST /api/report — pre-appointment report from symptom logs
app.post('/api/report', async (req, res) => {
  try {
    const { logs = [], profile = {} } = req.body;

    if (!logs.length) {
      return res.status(400).json({ error: 'No symptom logs provided.' });
    }

    const profileContext = profile.name
      ? `Patient: ${profile.name}, Age: ${profile.age || 'unknown'}.`
      : '';

    const prompt = `
${DENTAL_SYSTEM_PROMPT}

${profileContext}

Based on these dental symptom logs, generate a concise pre-appointment summary a patient can share with their dentist.
Include: symptom timeline, pain progression, affected areas, and any patterns you notice.
Keep it under 200 words. Format it professionally. Do not include urgency tags.

Symptom logs:
${JSON.stringify(logs, null, 2)}
    `.trim();

    const contents = [{ role: 'user', parts: [{ text: prompt }] }];
    const report = await callGemini(contents, 0.5);

    res.json({ report: report.trim() });

  } catch (err) {
    console.error('Report error:', err.message);
    res.status(500).json({ error: 'Report generation temporarily unavailable. Please try again.' });
  }
});

// ── Start server ─────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`DentAI API running on port ${PORT}`);
});
