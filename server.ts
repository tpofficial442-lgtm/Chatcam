import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

// Basic security headers (do not set X-Frame-Options because AI Studio runs inside an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-IP in-memory sliding window rate limit for AI endpoints
const aiRateWindow = new Map<string, number[]>();
const AI_RATE_LIMIT = 20;
const AI_WINDOW_MS = 60_000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = (aiRateWindow.get(ip) || []).filter((t) => now - t < AI_WINDOW_MS);
  if (timestamps.length >= AI_RATE_LIMIT) {
    aiRateWindow.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  aiRateWindow.set(ip, timestamps);
  return true;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

// ---------- Authenticated Media Upload & Byte-Range Streaming ----------
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let cachedFirebaseApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
  cachedFirebaseApiKey = rawCfg.apiKey || '';
} catch {
  cachedFirebaseApiKey = '';
}

const uploadRateWindow = new Map<string, number[]>();
const UPLOAD_RATE_LIMIT = 30;
const UPLOAD_WINDOW_MS = 60_000;

function checkUploadRateLimit(key: string): boolean {
  const now = Date.now();
  const timestamps = (uploadRateWindow.get(key) || []).filter((t) => now - t < UPLOAD_WINDOW_MS);
  if (timestamps.length >= UPLOAD_RATE_LIMIT) {
    uploadRateWindow.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  uploadRateWindow.set(key, timestamps);
  return true;
}

const ALLOWED_EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  '3gp': 'video/3gpp',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  aac: 'audio/aac',
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/3gpp': '3gp',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
};

const SAFE_MEDIA_FILENAME = /^[a-zA-Z0-9_-]+\.(jpg|png|webp|gif|mp4|webm|mov|m4a|mp3|ogg|wav|3gp|aac)$/;

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !cachedFirebaseApiKey) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cachedFirebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { users?: Array<{ localId?: string }> };
    return data.users?.[0]?.localId || null;
  } catch {
    return null;
  }
}

app.post(
  '/api/media/upload',
  express.raw({ type: () => true, limit: '25mb' }),
  async (req, res) => {
    const uid = await verifyFirebaseIdToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ error: 'Please sign in again to upload media.' });
      return;
    }

    if (!checkUploadRateLimit(uid)) {
      res.status(429).json({ error: 'Too many uploads right now. Please wait a moment.' });
      return;
    }

    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Empty media file.' });
      return;
    }
    if (body.length > 25 * 1024 * 1024) {
      res.status(413).json({ error: 'Media file exceeds the 25 MB limit.' });
      return;
    }

    const headerMime = String(req.headers['x-media-type'] || req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawExt = String(req.headers['x-media-ext'] || '')
      .trim()
      .toLowerCase()
      .replace(/^\./, '');

    let ext = MIME_TO_EXT[headerMime] || '';
    let contentType = headerMime;

    if (!ext && rawExt && ALLOWED_EXT_TO_MIME[rawExt]) {
      ext = rawExt;
      contentType = ALLOWED_EXT_TO_MIME[rawExt];
    }
    if (!ext || !ALLOWED_EXT_TO_MIME[ext]) {
      res.status(400).json({ error: `Unsupported media format (${headerMime || 'unknown'}).` });
      return;
    }
    if (!contentType.startsWith('image/') && !contentType.startsWith('video/') && !contentType.startsWith('audio/')) {
      contentType = ALLOWED_EXT_TO_MIME[ext];
    }

    const safeFileName = `${Date.now()}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}.${ext}`;
    const fullPath = path.join(UPLOADS_DIR, safeFileName);
    try {
      await fs.promises.writeFile(fullPath, body);
      res.status(201).json({
        url: `/api/media/${safeFileName}`,
        contentType,
        size: body.length,
      });
    } catch (err) {
      console.error('Media write error:', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'Could not save uploaded media file.' });
    }
  }
);

app.get('/api/media/:fileName', async (req, res) => {
  const fileName = String(req.params.fileName || '');
  if (!SAFE_MEDIA_FILENAME.test(fileName)) {
    res.status(400).json({ error: 'Invalid media identifier.' });
    return;
  }

  const fullPath = path.resolve(UPLOADS_DIR, fileName);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(403).end();
    return;
  }

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(fullPath);
    if (!stat.isFile()) {
      res.status(404).end();
      return;
    }
  } catch {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }

  const ext = path.extname(fileName).slice(1).toLowerCase();
  const mime = ALLOWED_EXT_TO_MIME[ext] || 'application/octet-stream';
  const total = stat.size;

  res.setHeader('Content-Type', mime);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(fullPath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', total);
  fs.createReadStream(fullPath).pipe(res);
});

// Server-side AI chat endpoint (Gemini Interactions API)
app.post('/api/ai/chat', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }

  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI Assistant is not configured on this server yet. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { prompt, history, mode } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > 2000) {
    res.status(400).json({ error: 'Please enter a message between 1 and 2000 characters.' });
    return;
  }

  const safeMode =
    typeof mode === 'string' && ['chat', 'captions', 'ideas', 'translate'].includes(mode)
      ? mode
      : 'chat';

  const systemByMode: Record<string, string> = {
    chat: 'You are chatcam AI, a warm, witty, culturally aware Indian creative companion inside the chatcam social media app. Help users write snappy messages, story captions, travel plans, festival wishes, Hinglish jokes, and daily ideas. Keep answers crisp, helpful, and under 220 words unless asked for more.',
    captions: 'You are chatcam Caption Studio. Generate 5 short, fresh, authentic photo/story captions tailored for Indian youth and creators (mix crisp English and tasteful Hinglish where natural, plus relevant hashtags). Keep formatting clean with numbered items.',
    ideas: 'You are chatcam Spotlight Director. Give 3 high-retention 15-30 second vertical video ideas tailored for Indian audiences, each with a Hook, Visual Beat, and Music/Lighting mood. Be concise and practical.',
    translate: 'You are chatcam Language Buddy. Help translate or rewrite the user text naturally into crisp English, Hinglish, or Hindi (Devanagari) as requested while keeping the tone casual and friend-friendly.',
  };

  try {
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter(
            (m): m is { role: string; text: string } =>
              m &&
              typeof m === 'object' &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.text === 'string' &&
              m.text.length <= 2000
          )
      : [];

    const combinedPrompt =
      safeHistory.length > 0
        ? [
            'Conversation so far:',
            ...safeHistory.map((m) => `${m.role === 'user' ? 'User' : 'chatcam AI'}: ${m.text}`),
            `User: ${prompt.trim()}`,
            'Reply as chatcam AI:',
          ].join('\n')
        : prompt.trim();

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: combinedPrompt,
      system_instruction: systemByMode[safeMode],
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'No reply was returned by the AI model. Please try again.' });
      return;
    }

    res.json({ reply, mode: safeMode });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to reach AI service.';
    console.error('AI chat error:', message);
    const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
    res.status(status).json({
      error:
        status === 429
          ? 'AI usage quota reached. Please wait a moment or check your billing tier in Settings > Secrets.'
          : 'Could not generate a response right now. Please try again.',
    });
  }
});

// Creative suggestions endpoint for Camera Editor captions
app.post('/api/ai/caption', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    return;
  }

  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI captioning requires GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { topic, imageBase64, mimeType } = req.body ?? {};
  const safeTopic = typeof topic === 'string' ? topic.slice(0, 240).trim() : '';

  try {
    const inputBlocks: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [];

    if (
      typeof imageBase64 === 'string' &&
      imageBase64.length > 0 &&
      imageBase64.length < 1_500_000 &&
      typeof mimeType === 'string' &&
      ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
    ) {
      inputBlocks.push({
        type: 'image',
        mime_type: mimeType,
        data: imageBase64,
      });
    }

    const captionPrompt = safeTopic
      ? `Write 3 short, fun, natural Indian social media story captions (under 12 words each) about: ${safeTopic}.`
      : 'Write 3 short, fun, natural Indian social media story captions (under 12 words each) for this photo.';

    inputBlocks.push({
      type: 'text',
      text: captionPrompt,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks.length === 1 ? captionPrompt : inputBlocks,
      system_instruction:
        'Return strictly valid JSON matching the requested schema. No extra prose.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            captions: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['captions'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"captions":[]}');
    const captions = Array.isArray(parsed.captions)
      ? parsed.captions.filter((c: unknown): c is string => typeof c === 'string').slice(0, 4)
      : [];
    res.json({ captions });
  } catch (err: unknown) {
    console.error('AI caption error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ error: 'Unable to generate captions right now.' });
  }
});

// Mount Vite in dev, or static dist in production
async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`chatcam server running on http://localhost:${PORT}`);
  });
}

start();
