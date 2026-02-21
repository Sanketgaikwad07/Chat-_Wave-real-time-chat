import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

export default function AuthPage() {
     const { login, register } = useAuth();
     const [tab, setTab] = useState<'login' | 'register'>('login');
     const [name, setName] = useState('');
     const [phone, setPhone] = useState('');
     const [email, setEmail] = useState('');
     const [password, setPassword] = useState('');
     const [showPw, setShowPw] = useState(false);
     const [loading, setLoading] = useState(false);
     const [error, setError] = useState('');

     const handleSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          setError('');
          setLoading(true);
          try {
               if (tab === 'login') {
                    await login({ phone: phone || undefined, email: email || undefined, password });
               } else {
                    if (!name.trim()) { setError('Name is required'); setLoading(false); return; }
                    if (!phone.trim()) { setError('Phone is required'); setLoading(false); return; }
                    if (password.length < 4) { setError('Password must be at least 4 characters'); setLoading(false); return; }
                    await register({ name: name.trim(), phone: phone.trim(), email: email || undefined, password });
               }
          } catch (err: any) {
               setError(err?.response?.data?.error || 'Something went wrong');
          } finally {
               setLoading(false);
          }
     };

     return (
          <div className="auth-page">
               <div className="auth-card">
                    <div className="auth-logo">
                         <div className="auth-logo-icon">💬</div>
                         <h1>ChatWave</h1>
                         <p>Secure, real-time messaging</p>
                    </div>

                    <div className="auth-tabs">
                         <button
                              id="tab-login"
                              className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
                              onClick={() => { setTab('login'); setError(''); }}
                         >
                              Sign In
                         </button>
                         <button
                              id="tab-register"
                              className={`auth-tab ${tab === 'register' ? 'active' : ''}`}
                              onClick={() => { setTab('register'); setError(''); }}
                         >
                              Register
                         </button>
                    </div>

                    <form className="auth-form" onSubmit={handleSubmit}>
                         {tab === 'register' && (
                              <div className="form-group">
                                   <label className="form-label">Full Name</label>
                                   <input
                                        id="input-name"
                                        className="form-input"
                                        type="text"
                                        placeholder="John Doe"
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        required
                                        autoComplete="name"
                                   />
                              </div>
                         )}

                         <div className="form-group">
                              <label className="form-label">Phone Number</label>
                              <input
                                   id="input-phone"
                                   className="form-input"
                                   type="tel"
                                   placeholder="+1 555 000 0000"
                                   value={phone}
                                   onChange={e => setPhone(e.target.value)}
                                   autoComplete="tel"
                              />
                         </div>

                         <div className="form-group">
                              <label className="form-label">Email {tab === 'login' ? '(or phone)' : '(optional)'}</label>
                              <input
                                   id="input-email"
                                   className="form-input"
                                   type="email"
                                   placeholder="you@example.com"
                                   value={email}
                                   onChange={e => setEmail(e.target.value)}
                                   autoComplete="email"
                              />
                         </div>

                         <div className="form-group">
                              <label className="form-label">Password</label>
                              <div className="form-input-wrap">
                                   <input
                                        id="input-password"
                                        className="form-input has-icon"
                                        type={showPw ? 'text' : 'password'}
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        required
                                        autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                                   />
                                   <span
                                        className="form-input-icon"
                                        onClick={() => setShowPw(!showPw)}
                                        role="button"
                                        aria-label="Toggle password visibility"
                                   >
                                        {showPw ? '🙈' : '👁️'}
                                   </span>
                              </div>
                         </div>

                         {error && <div className="auth-error" role="alert">{error}</div>}

                         <button id="auth-submit-btn" className="auth-btn" type="submit" disabled={loading}>
                              {loading ? <div className="spinner" /> : tab === 'login' ? '🔐 Sign In' : '🚀 Create Account'}
                         </button>
                    </form>
               </div>
          </div>
     );
}
