import { useState } from "react";
import { API_URL } from "./api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
function AuthScreen({ onAuth }){
  const [mode, setMode] = useState("login")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function post(path, body) {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    return res
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      if (mode === "signup") {
        if (!EMAIL_RE.test(email.trim())) return setError("Enter a valid email address")
        const res = await post("/signup", { username, email: email.trim(), password })
        if (res.status === 409) return setError("Username or email already taken")
        if (!res.ok) return setError("Check your details (password needs 8+ characters, valid email)")
      }
      const res = await post("/login", { username, password })
      if (!res.ok) return setError("Invalid username or password")
      onAuth()
    } catch {
      setError("Couldn't reach the server")
    } finally {
      setLoading(false)
    }
  }

  async function handleDemo() {
    setError("")
    setLoading(true)
    try {
      const res = await post("/demo-login", {})
      if (!res.ok) return setError("Demo isn't available right now")
      onAuth()
    } catch {
      setError("Couldn't reach the server")
    } finally {
      setLoading(false)
    }
  }

  return (
  <div className="auth-page">
    <div className="auth-hero">
      <div className="auth-logo">Chronicle</div>
      <p className="auth-tagline">Log the books you read. Keep the ones you love.</p>
    </div>

    <form className="auth-card" onSubmit={handleSubmit}>
      <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" required />
      {mode === "signup" && (
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
      )}
      <div className="password-field">
        <input
          type={showPassword ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          required
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          title={showPassword ? "Hide password" : "Show password"}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
            <circle cx="12" cy="12" r="3" />
            {showPassword && <path d="M3 3l18 18" />}
          </svg>
        </button>
      </div>
      {error && <p className="search-error">{error}</p>}
      <button className="btn-primary" type="submit" disabled={loading}>
        {loading ? "..." : mode === "login" ? "Log in" : "Sign up"}
      </button>
      <button
        type="button"
        className="link-btn"
        onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError("") }}
      >
        {mode === "login" ? "No account? Sign up" : "Have an account? Log in"}
      </button>
      <button type="button" className="btn-secondary" onClick={handleDemo} disabled={loading}>
        Preview without login/signup
      </button>     
    </form>
  </div>
    )
}

export default AuthScreen