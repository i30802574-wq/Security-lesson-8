/* ============================================================
   BookNest — Frontend logic (Vanilla JS)
   - Talks to the Express backend (/api/*)
   - Uses Local Storage for favorites
   - Handles search, filters, forms, modal, and AI chat
   ============================================================ */

const API = {
  books:       "/api/books",
  reviews:     "/api/reviews",
  leaderboard: "/api/leaderboard",
  chat:        "/api/chat",
};

// -------- Small helpers --------
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function showStatus(el, message, kind = "info") {
  if (!el) return;
  el.hidden = false;
  el.textContent = message;
  el.className = "status" + (kind === "error" ? " error" : "");
}

function hideStatus(el) { if (el) el.hidden = true; }

// -------- Local Storage favorites --------
const FAV_KEY = "booknest:favorites";
const getFavorites = () => JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
const setFavorites = (ids) => localStorage.setItem(FAV_KEY, JSON.stringify(ids));
function toggleFavorite(id) {
  const favs = new Set(getFavorites());
  favs.has(id) ? favs.delete(id) : favs.add(id);
  setFavorites([...favs]);
}

// ============================================================
// NAV toggle
// ============================================================
$("#navToggle")?.addEventListener("click", () => {
  $("#navLinks").classList.toggle("open");
});
$$("#navLinks a").forEach(a => a.addEventListener("click", () => $("#navLinks").classList.remove("open")));

// Footer year
$("#year").textContent = new Date().getFullYear();

// ============================================================
// BOOKS: fetch, render, search, filter, add
// ============================================================
const booksGrid   = $("#booksGrid");
const booksStatus = $("#booksStatus");

async function loadBooks() {
  hideStatus(booksStatus);
  booksGrid.innerHTML = `<p class="muted">Loading books…</p>`;
  try {
    const params = new URLSearchParams();
    const search = $("#searchInput").value.trim();
    const genre  = $("#genreFilter").value;
    if (search) params.set("search", search);
    if (genre)  params.set("genre", genre);

    const res = await fetch(`${API.books}?${params}`);
    if (!res.ok) throw new Error(await res.text());
    const books = await res.json();
    renderBooks(books);
  } catch (err) {
    booksGrid.innerHTML = "";
    showStatus(booksStatus,
      `Could not load books. Make sure Supabase is configured. (${err.message})`,
      "error");
  }
}

function renderBooks(books) {
  if (!books.length) {
    booksGrid.innerHTML = `<p class="muted">No books yet. Click “+ Add book” to create one.</p>`;
    return;
  }
  const favs = new Set(getFavorites());
  booksGrid.innerHTML = books.map(b => {
    const cover = b.cover_url
      ? `style="background-image:url('${escapeAttr(b.cover_url)}')"`
      : "";
    const isFav = favs.has(b.id);
    return `
      <article class="card book-card" data-id="${b.id}">
        <div class="cover" ${cover}></div>
        <h3>${escapeHtml(b.title)}</h3>
        <div class="meta">
          <span>${escapeHtml(b.author || "Unknown")}</span>
          <span>${escapeHtml(b.genre || "—")}</span>
        </div>
        <p class="muted">${escapeHtml(b.description || "")}</p>
        <div class="actions">
          <button class="icon-btn fav ${isFav ? "fav-on" : ""}" data-id="${b.id}">
            ${isFav ? "❤️ Saved" : "♡ Save"}
          </button>
          <button class="icon-btn review" data-id="${b.id}">⭐ Review</button>
          <button class="icon-btn delete" data-id="${b.id}">🗑️</button>
        </div>
      </article>
    `;
  }).join("");
}

// Delegated clicks inside the grid
booksGrid.addEventListener("click", async (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const id = t.dataset.id;

  if (t.classList.contains("fav")) {
    toggleFavorite(id);
    loadBooks();
  } else if (t.classList.contains("delete")) {
    if (!confirm("Delete this book?")) return;
    await fetch(`${API.books}/${id}`, { method: "DELETE" });
    loadBooks();
    loadLeaderboard();
  } else if (t.classList.contains("review")) {
    const reviewer = prompt("Your name?");
    if (!reviewer) return;
    const rating = Number(prompt("Rating 1–5?"));
    if (!(rating >= 1 && rating <= 5)) return alert("Rating must be between 1 and 5.");
    const comment = prompt("Optional comment:") || "";
    const res = await fetch(API.reviews, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book_id: id, reviewer, rating, comment }),
    });
    if (!res.ok) alert("Could not save review: " + (await res.text()));
    else loadLeaderboard();
  }
});

$("#searchInput").addEventListener("input", debounce(loadBooks, 250));
$("#genreFilter").addEventListener("change", loadBooks);

// -------- Add book modal --------
const modal = $("#bookModal");
$("#addBookBtn").addEventListener("click", () => { modal.hidden = false; });
$("#modalClose").addEventListener("click", () => { modal.hidden = true; });
modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });

$("#bookForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const statusEl = $("#bookFormStatus");
  statusEl.className = "form-status";
  statusEl.textContent = "Saving…";

  const fd = new FormData(e.target);
  const payload = Object.fromEntries(fd.entries());

  // Simple validation
  if (!payload.title || payload.title.trim().length < 2) {
    statusEl.textContent = "Title must be at least 2 characters.";
    statusEl.classList.add("err"); return;
  }
  if (!payload.author || payload.author.trim().length < 2) {
    statusEl.textContent = "Author is required.";
    statusEl.classList.add("err"); return;
  }

  try {
    const res = await fetch(API.books, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    statusEl.textContent = "Saved!";
    statusEl.classList.add("ok");
    e.target.reset();
    setTimeout(() => { modal.hidden = true; }, 500);
    loadBooks();
  } catch (err) {
    statusEl.textContent = "Error: " + err.message;
    statusEl.classList.add("err");
  }
});

// ============================================================
// LEADERBOARD
// ============================================================
async function loadLeaderboard() {
  const list = $("#leaderboardList");
  list.innerHTML = `<li class="muted">Loading…</li>`;
  try {
    const res = await fetch(API.leaderboard);
    if (!res.ok) throw new Error(await res.text());
    const rows = await res.json();
    if (!rows.length) {
      list.innerHTML = `<li class="muted">No reviews yet — be the first to rate a book!</li>`;
      return;
    }
    list.innerHTML = rows.map((b, i) => `
      <li>
        <span class="rank">#${i + 1}</span>
        <span>
          <strong>${escapeHtml(b.title)}</strong>
          <div class="muted" style="font-size:.85rem">${escapeHtml(b.author || "")}</div>
        </span>
        <span class="score">★ ${b.avg_rating} (${b.review_count})</span>
      </li>
    `).join("");
  } catch (err) {
    list.innerHTML = `<li class="muted">Leaderboard unavailable: ${escapeHtml(err.message)}</li>`;
  }
}

// ============================================================
// AI CHAT (Gemini via backend)
// ============================================================
$("#aiForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const prompt = $("#aiPrompt").value.trim();
  const out = $("#aiResult");
  const btn = $("#aiSubmit");

  if (!prompt) {
    out.hidden = false;
    out.textContent = "Please type a question first.";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Thinking…";
  out.hidden = false;
  out.textContent = "Contacting the AI librarian…";

  try {
    const res = await fetch(API.chat, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    out.textContent = data.reply;
  } catch (err) {
    out.textContent = "AI error: " + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Get recommendations";
  }
});

// ============================================================
// CONTACT FORM (client-side validation demo)
// ============================================================
$("#contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const status = $("#contactStatus");
  const form = e.target;
  const { name, email, message } = Object.fromEntries(new FormData(form).entries());

  status.className = "form-status";
  if (!name || name.length < 2)      return fail("Please enter your name.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Please enter a valid email.");
  if (!message || message.length < 10) return fail("Message should be at least 10 characters.");

  status.textContent = "Thanks! Your message was captured locally.";
  status.classList.add("ok");
  form.reset();

  function fail(msg) { status.textContent = msg; status.classList.add("err"); }
});

// ============================================================
// Utils
// ============================================================
function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, s => (
    { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[s]
  ));
}
function escapeAttr(str = "") { return escapeHtml(str).replace(/`/g, "&#96;"); }

// ============================================================
// Boot
// ============================================================
loadBooks();
loadLeaderboard();
