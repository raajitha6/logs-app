# 📚 Chronicle

*A personal reading tracker — like Letterboxd, but for books.*

![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=flat&logo=fastapi)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=flat&logo=postgresql&logoColor=white)
![Status](https://img.shields.io/badge/status-in%20progress-yellow)

---

## ✨ Features

- 🔐 Accounts with signup and login (JWT in an httpOnly cookie, passwords hashed)
- 🔍 Search books via Open Library, or add one manually
- ⭐ Log ratings, written reviews, and the date you read a book
- 📖 A readlist for what's next, with one-click "mark as read"
- 🗓️ Diary view grouped by month and day
- 🪵 Bookshelf view: the books you've read as covers on wooden shelves
- 🧭 Feed with personalised recommendations (TF-IDF cosine similarity on your ratings) and Open Library's weekly trending books
- 🌗 Light / dark mode

## 🛠️ Stack

| Layer | Tech |
|---|---|
| Frontend | React (Vite) |
| Backend | FastAPI, PyJWT, scikit-learn |
| Database | PostgreSQL + SQLAlchemy 2.0 + Alembic (pg8000 driver) |
| Book data | Open Library API |

## 🚀 Running locally

**Backend**
```bash
cd backend
.venv\Scripts\Activate.ps1
python -m alembic upgrade head
python -m uvicorn main:app --reload
```
→ `http://localhost:8000` (docs at `/docs`)

**Frontend**
```bash
cd frontend
npm install
npm run dev
```
→ `http://localhost:5173`

Requires a local PostgreSQL database. Copy `backend/.env.example` to `backend/.env` and fill in your own `DATABASE_URL` and `JWT_SECRET` (generate one with `python -c "import secrets; print(secrets.token_hex(32))"`). Use `localhost` everywhere, not `127.0.0.1`, or the auth cookie won't be sent.

**backend/.env.example**

```bash
DATABASE_URL=postgresql+pg8000://USER:PASSWORD@localhost:5432/DBNAME
JWT_SECRET=change-me-to-a-long-random-string
```

---

*Built as a full-stack learning project.*