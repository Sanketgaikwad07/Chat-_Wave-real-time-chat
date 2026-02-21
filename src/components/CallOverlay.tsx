import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { CallState } from '../types';
import { socketService } from '../services/socket';

interface Props {
     call: CallState;
     localUserId: string;
     onEnd: () => void;
     onAnswer?: () => void;
}

const ICE_SERVERS = {
     iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
     ],
};

export default function CallOverlay({ call, localUserId, onEnd, onAnswer }: Props) {
     const localVideoRef = useRef<HTMLVideoElement>(null);
     const remoteVideoRef = useRef<HTMLVideoElement>(null);
     const pcRef = useRef<RTCPeerConnection | null>(null);
     const localStreamRef = useRef<MediaStream | null>(null);

     const [muted, setMuted] = useState(false);
     const [cameraOff, setCameraOff] = useState(false);
     const [callTime, setCallTime] = useState(0);
     const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

     const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

     const cleanup = useCallback(() => {
          timerRef.current && clearInterval(timerRef.current);
          localStreamRef.current?.getTracks().forEach(t => t.stop());
          pcRef.current?.close();
          localStreamRef.current = null;
          pcRef.current = null;
     }, []);

     const startTimer = () => {
          timerRef.current = setInterval(() => setCallTime(t => t + 1), 1000);
     };

     const setupPeerConnection = useCallback(async () => {
          const pc = new RTCPeerConnection(ICE_SERVERS);
          pcRef.current = pc;

          // Get local media
          const stream = await navigator.mediaDevices.getUserMedia({
               audio: true,
               video: call.callType === 'video',
          });
          localStreamRef.current = stream;

          if (localVideoRef.current) {
               localVideoRef.current.srcObject = stream;
          }

          stream.getTracks().forEach(t => pc.addTrack(t, stream));

          pc.ontrack = (e) => {
               if (remoteVideoRef.current && e.streams[0]) {
                    remoteVideoRef.current.srcObject = e.streams[0];
               }
          };

          pc.onicecandidate = (e) => {
               if (e.candidate) {
                    socketService.emit('ice_candidate', { to: call.remoteUserId, candidate: e.candidate });
               }
          };

          pc.onconnectionstatechange = () => {
               if (pc.connectionState === 'connected') {
                    startTimer();
               }
          };

          return pc;
     }, [call.callType, call.remoteUserId]);

     // Initiate call (outgoing)
     useEffect(() => {
          if (call.direction !== 'outgoing' || call.status !== 'calling') return;

          const init = async () => {
               const pc = await setupPeerConnection();
               const offer = await pc.createOffer();
               await pc.setLocalDescription(offer);
               socketService.emit('call_user', { to: call.remoteUserId, offer, callType: call.callType });
          };

          init().catch(console.error);

          const handleAnswer = async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
               if (pcRef.current) {
                    await pcRef.current.setRemoteDescription(answer);
               }
          };

          const handleIce = async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
               try { await pcRef.current?.addIceCandidate(candidate); } catch (_) { }
          };

          const handleRejected = () => { cleanup(); onEnd(); };
          const handleEnded = () => { cleanup(); onEnd(); };

          socketService.on('call_answered', handleAnswer);
          socketService.on('ice_candidate', handleIce);
          socketService.on('call_rejected', handleRejected);
          socketService.on('call_ended', handleEnded);

          return () => {
               socketService.off('call_answered', handleAnswer);
               socketService.off('ice_candidate', handleIce);
               socketService.off('call_rejected', handleRejected);
               socketService.off('call_ended', handleEnded);
          };
     }, [call, setupPeerConnection, cleanup, onEnd]);

     // Answer call (incoming)
     const handleAnswer = useCallback(async () => {
          const pc = await setupPeerConnection();
          if (call.offer) {
               await pc.setRemoteDescription(call.offer);
               const answer = await pc.createAnswer();
               await pc.setLocalDescription(answer);
               socketService.emit('call_answer', { to: call.remoteUserId, answer });
          }
          if (onAnswer) onAnswer();

          const handleIce = async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
               try { await pcRef.current?.addIceCandidate(candidate); } catch (_) { }
          };

          const handleEnded = () => { cleanup(); onEnd(); };

          socketService.on('ice_candidate', handleIce);
          socketService.on('call_ended', handleEnded);
     }, [call, setupPeerConnection, onAnswer, cleanup, onEnd]);

     const handleEnd = () => {
          socketService.emit('call_end', { to: call.remoteUserId });
          cleanup();
          onEnd();
     };

     const handleReject = () => {
          socketService.emit('call_reject', { to: call.remoteUserId });
          cleanup();
          onEnd();
     };

     const toggleMute = () => {
          const track = localStreamRef.current?.getAudioTracks()[0];
          if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); }
     };

     const toggleCamera = () => {
          const track = localStreamRef.current?.getVideoTracks()[0];
          if (track) { track.enabled = !track.enabled; setCameraOff(!track.enabled); }
     };

     const initials = call.remoteName?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';

     const isConnected = call.status === 'connected';
     const isIncoming = call.direction === 'incoming' && call.status === 'ringing';

     return (
          <div className="call-overlay">
               {/* Video streams */}
               {call.callType === 'video' && (
                    <div className="call-video-area">
                         <video ref={remoteVideoRef} className="call-remote-video" autoPlay playsInline />
                         <video ref={localVideoRef} className="call-local-video" autoPlay playsInline muted />
                    </div>
               )}

               {/* Audio-only local video (hidden) */}
               {call.callType === 'audio' && (
                    <video ref={localVideoRef} autoPlay playsInline muted style={{ display: 'none' }} />
               )}

               {/* User info */}
               <div className="call-user-info">
                    <div className="call-avatar">
                         {call.remoteAvatar ? <img src={call.remoteAvatar} alt={call.remoteName} /> : initials}
                    </div>
                    <div className="call-name">{call.remoteName || 'Unknown'}</div>
                    <div className="call-status">
                         {call.status === 'calling' && '📞 Calling...'}
                         {call.status === 'ringing' && (call.direction === 'incoming' ? '📲 Incoming Call' : '📞 Ringing...')}
                         {call.status === 'connected' && `🔴 ${formatTime(callTime)}`}
                         {call.status === 'ended' && '📵 Call Ended'}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                         {call.callType === 'video' ? '📹 Video Call' : '🎙️ Voice Call'}
                    </div>
               </div>

               {/* Call controls */}
               <div className="call-controls">
                    {!isIncoming && (
                         <>
                              <div className="call-control-btn">
                                   <button
                                        id="call-mute-btn"
                                        className={`ctrl-btn ${muted ? 'active' : ''}`}
                                        onClick={toggleMute}
                                        title={muted ? 'Unmute' : 'Mute'}
                                   >
                                        {muted ? '🔇' : '🎙️'}
                                   </button>
                                   <span>{muted ? 'Unmute' : 'Mute'}</span>
                              </div>

                              {call.callType === 'video' && (
                                   <div className="call-control-btn">
                                        <button
                                             id="call-camera-btn"
                                             className={`ctrl-btn ${cameraOff ? 'active' : ''}`}
                                             onClick={toggleCamera}
                                             title={cameraOff ? 'Camera On' : 'Camera Off'}
                                        >
                                             {cameraOff ? '📵' : '📹'}
                                        </button>
                                        <span>{cameraOff ? 'Turn On' : 'Camera'}</span>
                                   </div>
                              )}

                              <div className="call-control-btn">
                                   <button id="call-end-btn" className="ctrl-btn end-call-btn" onClick={handleEnd} title="End Call">
                                        📵
                                   </button>
                                   <span>End</span>
                              </div>
                         </>
                    )}

                    {isIncoming && (
                         <>
                              <div className="call-control-btn">
                                   <button id="call-reject-btn" className="ctrl-btn end-call-btn" onClick={handleReject} title="Reject">
                                        📵
                                   </button>
                                   <span>Decline</span>
                              </div>

                              <div className="call-control-btn">
                                   <button id="call-answer-btn" className="ctrl-btn answer-call-btn" onClick={handleAnswer} title="Answer">
                                        📞
                                   </button>
                                   <span>Answer</span>
                              </div>
                         </>
                    )}
               </div>
          </div>
     );
}
