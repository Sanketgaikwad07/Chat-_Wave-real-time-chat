import React, { useState, useRef, useEffect, useCallback } from 'react';
import { api } from '../services/api';

interface Props {
     onSend: (fileUrl: string, fileName: string, fileType: string) => void;
     onCancel: () => void;
}

export default function VoiceNoteRecorder({ onSend, onCancel }: Props) {
     const [recording, setRecording] = useState(false);
     const [paused, setPaused] = useState(false);
     const [elapsed, setElapsed] = useState(0);
     const [uploading, setUploading] = useState(false);
     const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
     const [audioUrl, setAudioUrl] = useState<string | null>(null);
     const [playing, setPlaying] = useState(false);
     const [waveform, setWaveform] = useState<number[]>(Array(40).fill(5));
     const [progress, setProgress] = useState(0);

     const mediaRecorderRef = useRef<MediaRecorder | null>(null);
     const chunksRef = useRef<Blob[]>([]);
     const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
     const audioRef = useRef<HTMLAudioElement | null>(null);
     const animFrameRef = useRef<number>(0);
     const analyserRef = useRef<AnalyserNode | null>(null);
     const streamRef = useRef<MediaStream | null>(null);

     const startRecording = useCallback(async () => {
          try {
               const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
               streamRef.current = stream;
               const ctx = new AudioContext();
               const source = ctx.createMediaStreamSource(stream);
               const analyser = ctx.createAnalyser();
               analyser.fftSize = 256;
               source.connect(analyser);
               analyserRef.current = analyser;

               const mr = new MediaRecorder(stream, { mimeType: 'audio/webm' });
               mediaRecorderRef.current = mr;
               chunksRef.current = [];
               mr.ondataavailable = e => chunksRef.current.push(e.data);
               mr.onstop = () => {
                    const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
                    setAudioBlob(blob);
                    setAudioUrl(URL.createObjectURL(blob));
                    stream.getTracks().forEach(t => t.stop());
               };
               mr.start(100);
               setRecording(true);
               setElapsed(0);
               timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000);

               // Waveform animation
               const drawWave = () => {
                    if (!analyserRef.current) return;
                    const data = new Uint8Array(analyserRef.current.fftSize);
                    analyserRef.current.getByteTimeDomainData(data);
                    const bars: number[] = [];
                    const step = Math.floor(data.length / 40);
                    for (let i = 0; i < 40; i++) {
                         const val = data[i * step] - 128;
                         bars.push(Math.max(3, Math.abs(val) * 0.6));
                    }
                    setWaveform(bars);
                    animFrameRef.current = requestAnimationFrame(drawWave);
               };
               drawWave();
          } catch {
               alert('Microphone access denied');
               onCancel();
          }
     }, [onCancel]);

     useEffect(() => {
          startRecording();
          return () => {
               cancelAnimationFrame(animFrameRef.current);
               if (timerRef.current) clearInterval(timerRef.current);
               streamRef.current?.getTracks().forEach(t => t.stop());
          };
     }, [startRecording]);

     const stopRecording = () => {
          mediaRecorderRef.current?.stop();
          setRecording(false);
          setPaused(false);
          cancelAnimationFrame(animFrameRef.current);
          if (timerRef.current) clearInterval(timerRef.current);
     };

     const handleSend = async () => {
          if (!audioBlob) return;
          setUploading(true);
          try {
               const file = new File([audioBlob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
               const res = await api.uploadFile(file);
               onSend(res.fileUrl, res.fileName, res.fileType);
          } catch (_) {
               alert('Failed to send voice note');
          }
          setUploading(false);
     };

     const togglePlay = () => {
          if (!audioUrl) return;
          if (!audioRef.current) {
               audioRef.current = new Audio(audioUrl);
               audioRef.current.ontimeupdate = () => {
                    const a = audioRef.current!;
                    setProgress(a.duration ? (a.currentTime / a.duration) * 100 : 0);
               };
               audioRef.current.onended = () => { setPlaying(false); setProgress(0); };
          }
          if (playing) { audioRef.current.pause(); setPlaying(false); }
          else { audioRef.current.play(); setPlaying(true); }
     };

     const fmt = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

     return (
          <div className="voice-recorder" style={{
               display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
               background: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)',
               border: '1px solid var(--border)', margin: '0 8px 8px',
          }}>
               {/* Waveform / Playback */}
               <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1, height: 36, overflow: 'hidden' }}>
                    {waveform.map((h, i) => (
                         <div key={i} style={{
                              width: 3, height: h, minHeight: 3, maxHeight: 36,
                              borderRadius: 2,
                              background: audioBlob
                                   ? (i < (progress / 100) * 40 ? 'var(--accent)' : 'var(--text-muted)')
                                   : recording
                                        ? `hsl(${160 + i * 2}, 70%, ${50 + (i % 5) * 5}%)`
                                        : 'var(--text-muted)',
                              transition: 'height 0.05s',
                         }} />
                    ))}
               </div>

               {/* Timer */}
               <span style={{ fontSize: 13, fontWeight: 600, color: recording ? '#ef5350' : 'var(--accent)', minWidth: 40 }}>
                    {recording && <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#ef5350', marginRight: 4, animation: 'pulse 1s infinite' }} />}
                    {fmt(elapsed)}
               </span>

               {/* Controls */}
               {recording ? (
                    <button
                         className="modal-btn modal-btn-primary"
                         style={{ padding: '6px 12px', fontSize: 13 }}
                         onClick={stopRecording}
                    >
                         ⏹ Stop
                    </button>
               ) : audioBlob ? (
                    <>
                         <button className="icon-btn" onClick={togglePlay} title={playing ? 'Pause' : 'Play'} style={{ fontSize: 18 }}>
                              {playing ? '⏸' : '▶️'}
                         </button>
                         {uploading ? (
                              <div className="spinner" style={{ width: 20, height: 20, borderColor: 'rgba(0,168,132,0.3)', borderTopColor: 'var(--accent)' }} />
                         ) : (
                              <button className="send-btn" style={{ width: 36, height: 36, fontSize: 16 }} onClick={handleSend} title="Send">➤</button>
                         )}
                    </>
               ) : null}

               <button className="icon-btn" onClick={onCancel} title="Cancel" style={{ color: '#ef5350', fontSize: 18 }}>✕</button>
          </div>
     );
}
