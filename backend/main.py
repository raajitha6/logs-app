from fastapi import FastAPI, Depends, HTTPException, Response
from sqlalchemy.orm import Session
from database import get_db
import models, schemas
from werkzeug.security import generate_password_hash, check_password_hash
from auth import create_access_token, get_current_user, ACCESS_TOKEN_EXPIRE_MINUTES
from sqlalchemy.exc import IntegrityError
import re
from recommender import recommend, get_work_info, get_trending
import os

CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
COOKIE_SAMESITE = os.getenv("COOKIE_SAMESITE", "lax")

app = FastAPI()

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=['*'],
    allow_headers=['*'],
    allow_credentials=True,
)

def set_auth_cookie(response: Response, user_id: int):
    response.set_cookie(
        key="access_token",
        value=create_access_token(user_id),
        httponly=True,
        samesite=COOKIE_SAMESITE,
        secure=COOKIE_SECURE,
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )

def writable_user(current_user: models.User = Depends(get_current_user)):
    if current_user.username == "demo":
        raise HTTPException(status_code=403, detail="Demo is read-only")
    return current_user

@app.get('/health')
def health():
    return {'status': 'cool'}

@app.get("/entries", response_model=list[schemas.EntryOut])
def list_entries(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return db.query(models.Entry).filter(models.Entry.user_id == current_user.id).all()

@app.post("/entries", response_model=schemas.EntryOut)
def create_entry(entry: schemas.EntryCreate, db: Session = Depends(get_db), current_user: models.User = Depends(writable_user)):
    db_entry = models.Entry(**entry.model_dump(), user_id=current_user.id)
    db.add(db_entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Already in your shelf")
    db.refresh(db_entry)
    return db_entry

@app.patch("/entries/{entry_id}", response_model=schemas.EntryOut)
def update_entry(entry_id: int, entry: schemas.EntryUpdate, db: Session = Depends(get_db), current_user: models.User = Depends(writable_user)):
    db_entry = db.query(models.Entry).filter(
        models.Entry.id == entry_id, models.Entry.user_id == current_user.id
    ).first()
    if not db_entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    for key, value in entry.model_dump(exclude_unset=True).items():
        setattr(db_entry, key, value)
    db.commit()
    db.refresh(db_entry)
    return db_entry

@app.delete("/entries/{entry_id}")
def delete_entry(entry_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(writable_user)):
    db_entry = db.query(models.Entry).filter(
        models.Entry.id == entry_id, models.Entry.user_id == current_user.id
    ).first()
    if not db_entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    db.delete(db_entry)
    db.commit()
    return {"ok": True}

@app.get("/recommendations", response_model=list[schemas.RecommendationOut])
def recommendations(limit: int = 12, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    entries = db.query(models.Entry).filter(models.Entry.user_id == current_user.id).all()
    return recommend(entries, limit=limit)

@app.get("/book-summary")
def book_summary(work_key: str, current_user: models.User = Depends(get_current_user)):
    if not re.fullmatch(r"/works/OL\d+W", work_key):
        raise HTTPException(status_code=400, detail="Invalid work key")
    return get_work_info(work_key)   

@app.get("/trending", response_model=list[schemas.TrendingOut])
def trending(limit: int = 12, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    owned = {
        k for (k,) in db.query(models.Entry.work_key)
        .filter(models.Entry.user_id == current_user.id, models.Entry.work_key.isnot(None))
        .all()
    }
    return [b for b in get_trending(40) if b["work_key"] not in owned][:limit]

@app.post("/signup", response_model=schemas.UserOut, status_code=201)
def signup(user: schemas.UserCreate, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(
        (models.User.username == user.username) | (models.User.email == user.email)
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Username or email already taken")

    db_user = models.User(
        username=user.username,
        email=user.email,
        password_hash=generate_password_hash(user.password),
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


@app.post("/demo-login", response_model=schemas.UserOut)
def demo_login(response: Response, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.username == "demo").first()
    if not user:
        raise HTTPException(status_code=404, detail="Demo not available")
    set_auth_cookie(response, user.id)
    return user


@app.post("/login", response_model=schemas.UserOut)
def login(credentials: schemas.LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.username == credentials.username).first()
    if not user or not check_password_hash(user.password_hash, credentials.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    set_auth_cookie(response, user.id)
    return user

@app.post("/logout")
def logout(response: Response):
    response.delete_cookie("access_token", path="/", secure=COOKIE_SECURE, samesite=COOKIE_SAMESITE)
    return {"ok": True}

@app.get("/me", response_model=schemas.UserOut)
def me(current_user: models.User = Depends(get_current_user)):
    return current_user