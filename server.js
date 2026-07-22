/**
 * BookNest — Express backend
 *
 * Responsibilities:
 *  - Serve the static frontend (index.html, style.css, script.js)
 *  - Expose /config with PUBLIC values only (Supabase URL + anon key)
 *  - Proxy chat requests to Gemini so the API key never reaches the browser
 *  - Provide CRUD endpoints for the "books" and "reviews" tables in Supabase
 *
 * Environment variables (see .env.example):
 *  - PORT
 *  - SUPABASE_URL, SUPABASE_ANON_KEY
 *  - GEMINI_API_KEY, GEMINI_MODEL
 */

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// -------- Middleware --------
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname)));

// -------- Supabase client (server-side) --------
// Using the anon key is fine here because RLS policies protect each table.
let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
  supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
  );
} else {
  console.warn('[BookNest] SUPABASE_URL / SUPABASE_ANON_KEY not set. Database routes will return 503.');
}

function requireSupabase(req, res, next) {
  if (!supabase) {
    return res.status(503).json({ error: 'Supabase is not configured on the server.' });
  }
  next();
}

// -------- Public config for the browser --------
// Only exposes values that are safe to be public (anon key + URL).
app.get('/config', (req, res) => {
  res.json({
    supabaseUrl: process.env.SUPABASE_URL || null,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || null,
    hasGemini: Boolean(process.env.GEMINI_API_KEY),
  });
});

// -------- Health check --------
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// ==========================================================
//                       BOOKS CRUD
// ==========================================================

// GET /api/books?search=&genre=
app.get('/api/books', requireSupabase, async (req, res) => {
  try {
    const { search, genre } = req.query;
    let query = supabase.from('books').select('*').order('created_at', { ascending: false });

    if (genre) query = query.eq('genre', genre);
    if (search) query = query.ilike('title', `%${search}%`);

    const { data, error } = await query;
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/books
app.post('/api/books', requireSupabase, async (req, res) => {
  try {
    const { title, author, genre, description, cover_url } = req.body || {};
    if (!title || !author) {
      return res.status(400).json({ error: 'title and author are required' });
    }
    const { data, error } = await supabase
      .from('books')
      .insert([{ title, author, genre, description, cover_url }])
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/books/:id
app.put('/api/books/:id', requireSupabase, async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabase
      .from('books')
      .update(req.body)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/books/:id
app.delete('/api/books/:id', requireSupabase, async (req, res) => {
  try {
    const { error } = await supabase.from('books').delete().eq('id', req.params.id);
    if (error) throw error;
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================================
//                       REVIEWS (advanced feature)
// ==========================================================
// Each review has a rating (1..5). The leaderboard aggregates average rating per book.

// GET /api/reviews?book_id=
app.get('/api/reviews', requireSupabase, async (req, res) => {
  try {
    const { book_id } = req.query;
    let query = supabase.from('reviews').select('*').order('created_at', { ascending: false });
    if (book_id) query = query.eq('book_id', book_id);
    const { data, error } = await query;
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reviews
app.post('/api/reviews', requireSupabase, async (req, res) => {
  try {
    const { book_id, reviewer, rating, comment } = req.body || {};
    if (!book_id || !reviewer || !rating) {
      return res.status(400).json({ error: 'book_id, reviewer and rating are required' });
    }
    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'rating must be between 1 and 5' });
    }
    const { data, error } = await supabase
      .from('reviews')
      .insert([{ book_id, reviewer, rating: numericRating, comment }])
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/leaderboard — top rated books
app.get('/api/leaderboard', requireSupabase, async (req, res) => {
  try {
    const { data: books, error: bErr } = await supabase.from('books').select('*');
    if (bErr) throw bErr;
    const { data: reviews, error: rErr } = await supabase.from('reviews').select('book_id, rating');
    if (rErr) throw rErr;

    const stats = {};
    for (const r of reviews) {
      if (!stats[r.book_id]) stats[r.book_id] = { total: 0, count: 0 };
      stats[r.book_id].total += r.rating;
      stats[r.book_id].count += 1;
    }
    const board = books
      .map(b => {
        const s = stats[b.id] || { total: 0, count: 0 };
        return {
          ...b,
          avg_rating: s.count ? +(s.total / s.count).toFixed(2) : 0,
          review_count: s.count,
        };
      })
      .sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count)
      .slice(0, 10);

    res.json(board);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================================
//                       GEMINI CHAT PROXY
// ==========================================================
// The frontend NEVER holds the Gemini API key. It POSTs a prompt here and the
// server calls Gemini using process.env.GEMINI_API_KEY.
app.post('/api/chat', async (req, res) => {
  try {
    const { prompt } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt (string) is required' });
    }
    if (prompt.length > 2000) {
      return res.status(400).json({ error: 'prompt too long (max 2000 chars)' });
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }
    const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const systemPreamble =
      'You are BookNest, a friendly book recommendation assistant. ' +
      'Give concise, well-structured suggestions with title, author, and a one-line reason.';

    const geminiRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          { role: 'user', parts: [{ text: `${systemPreamble}\n\nUser: ${prompt}` }] },
        ],
      }),
    });

    if (!geminiRes.ok) {
      const text = await geminiRes.text();
      return res.status(geminiRes.status).json({ error: 'Gemini error', details: text });
    }

    const data = await geminiRes.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('\n').trim() ||
      'No response from Gemini.';

    res.json({ reply });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------- SPA fallback: serve index.html for unknown non-API routes --------
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'index.html'));
});

// -------- Start (skipped on Vercel serverless) --------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`[BookNest] Server ready on http://localhost:${PORT}`);
  });
}

module.exports = app;
