import React, { useState, useRef, useEffect } from 'react';

interface Props {
     conversationName: string;
     onUnlock: (pin: string) => boolean; // returns true if correct
     onCancel: () => void;
     onSetPin?: (pin: string) => void;   // if undefined → unlock mode only
     mode: 'unlock' | 'setpin';
}

export default function ChatLockModal({ conversationName, onUnlock, onCancel, onSetPin, mode }: Props) {
     const [pin, setPin] = useState(['', '', '', '']);
     const [confirmPin, setConfirmPin] = useState(['', '', '', '']);
     const [phase, setPhase] = useState<'enter' | 'confirm'>(mode === 'setpin' ? 'enter' : 'unlock');
     const [error, setError] = useState('');
     const [shake, setShake] = useState(false);
     const refs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

     useEffect(() => { refs[0].current?.focus(); }, []);

     const triggerShake = () => {
          setShake(true);
          setTimeout(() => setShake(false), 500);
     };

     const handleDigit = (i: number, val: string, isPrimary: boolean) => {
          const digits = isPrimary ? [...pin] : [...confirmPin];
          digits[i] = val.slice(-1).replace(/\D/, '');
          isPrimary ? setPin(digits) : setConfirmPin(digits);
          setError('');
          if (val && i < 3) refs[i + 1].current?.focus();
          if (digits.every(d => d !== '') && i === 3) handleSubmit(digits, isPrimary);
     };

     const handleKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>, isPrimary: boolean) => {
          if (e.key === 'Backspace' && !e.currentTarget.value && i > 0) {
               refs[i - 1].current?.focus();
               const digits = isPrimary ? [...pin] : [...confirmPin];
               digits[i - 1] = '';
               isPrimary ? setPin(digits) : setConfirmPin(digits);
          }
     };

     const handleSubmit = (digits: string[], isPrimary: boolean) => {
          const code = digits.join('');
          if (code.length < 4) { setError('Enter all 4 digits'); return; }

          if (mode === 'unlock') {
               const ok = onUnlock(code);
               if (!ok) {
                    setError('Incorrect PIN. Try again.');
                    setPin(['', '', '', '']);
                    setTimeout(() => refs[0].current?.focus(), 50);
                    triggerShake();
               }
               return;
          }

          // setpin mode
          if (isPrimary && phase === 'enter') {
               setPhase('confirm');
               setTimeout(() => refs[0].current?.focus(), 50);
               return;
          }
          if (!isPrimary || phase === 'confirm') {
               const confirmCode = confirmPin.join('') || code;
               const original = pin.join('');
               if (confirmCode !== original) {
                    setError("PINs don't match. Try again.");
                    setConfirmPin(['', '', '', '']);
                    setTimeout(() => refs[0].current?.focus(), 50);
                    triggerShake();
                    return;
               }
               onSetPin?.(original);
          }
     };

     const currentPhasePin = phase === 'confirm' ? confirmPin : pin;
     const isConfirmPhase = phase === 'confirm';

     return (
          <div className="modal-overlay" onClick={onCancel}>
               <div className={`modal lock-modal ${shake ? 'shake' : ''}`} onClick={e => e.stopPropagation()}
                    style={{ maxWidth: 380, textAlign: 'center' }}>
                    <div style={{ fontSize: 48, marginBottom: 8 }}>🔒</div>
                    <h2 className="modal-title" style={{ justifyContent: 'center' }}>
                         {mode === 'unlock' ? `Unlock chat with ${conversationName}` : isConfirmPhase ? 'Confirm PIN' : 'Set Chat PIN'}
                    </h2>
                    {mode === 'setpin' && (
                         <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>
                              {isConfirmPhase ? 'Re-enter your new PIN to confirm' : 'Choose a 4-digit PIN to lock this chat'}
                         </p>
                    )}
                    {mode === 'unlock' && (
                         <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>
                              Enter your 4-digit PIN
                         </p>
                    )}

                    {/* PIN dots */}
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 24 }}>
                         {[0, 1, 2, 3].map(i => (
                              <input
                                   key={i}
                                   ref={isConfirmPhase ? refs[i] : refs[i]}
                                   type="password"
                                   inputMode="numeric"
                                   maxLength={1}
                                   value={currentPhasePin[i]}
                                   onChange={e => handleDigit(i, e.target.value, !isConfirmPhase)}
                                   onKeyDown={e => handleKeyDown(i, e, !isConfirmPhase)}
                                   style={{
                                        width: 52, height: 60, textAlign: 'center', fontSize: 28, fontWeight: 700,
                                        background: 'var(--bg-input)', border: `2px solid ${currentPhasePin[i] ? 'var(--accent)' : 'var(--border)'}`,
                                        borderRadius: 12, color: 'var(--text-primary)', outline: 'none',
                                        transition: 'border-color 0.2s',
                                   }}
                              />
                         ))}
                    </div>

                    {error && (
                         <div style={{ color: '#ef5350', fontSize: 13, marginBottom: 16, fontWeight: 500 }}>{error}</div>
                    )}

                    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                         <button className="modal-btn modal-btn-secondary" onClick={onCancel} style={{ flex: 1 }}>
                              Cancel
                         </button>
                         <button
                              className="modal-btn modal-btn-primary"
                              style={{ flex: 1 }}
                              onClick={() => handleSubmit(currentPhasePin, !isConfirmPhase)}
                         >
                              {mode === 'unlock' ? '🔓 Unlock' : isConfirmPhase ? '✅ Confirm PIN' : 'Next →'}
                         </button>
                    </div>
               </div>
          </div>
     );
}
