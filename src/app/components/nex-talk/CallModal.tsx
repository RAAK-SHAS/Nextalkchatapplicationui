import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, MicOff, Video as VideoIcon, VideoOff, PhoneOff, Users, Monitor, MonitorOff, Phone, AlertTriangle } from 'lucide-react';
import { Avatar } from './ui/Avatar';
import { api } from '../../utils/api';
import { toast } from 'sonner';

interface CallModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeChat: {
    name: string;
    avatar: string;
    id?: string;
  } | undefined;
  currentUser: any;
  isVideo?: boolean;
  incomingCallSignal?: any;
  initialSignals?: any[];
}

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

export const CallModal: React.FC<CallModalProps> = ({ 
  isOpen, 
  onClose, 
  activeChat, 
  currentUser,
  isVideo = false,
  incomingCallSignal,
  initialSignals = []
}) => {
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(isVideo);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [status, setStatus] = useState<'calling' | 'ringing' | 'connected' | 'ended' | 'reconnecting'>('calling');
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPermissionError, setIsPermissionError] = useState(false);
  
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  
  const signalIntervalRef = useRef<any>(null);
  const pendingCandidates = useRef<RTCIceCandidate[]>([]);

  // Mock Media Stream for Environment Compatibility
  // Defined early to be available
  const getMockMediaStream = (video: boolean, audio: boolean) => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      
      const stream = new MediaStream();

      if (video && ctx) {
        // Draw animation to canvas
        const draw = () => {
             ctx.fillStyle = '#333';
             ctx.fillRect(0, 0, 640, 480);
             ctx.fillStyle = '#4F6EF7';
             ctx.beginPath();
             ctx.arc(320, 240, 100 + Math.sin(Date.now() / 500) * 50, 0, Math.PI * 2);
             ctx.fill();
             ctx.fillStyle = 'white';
             ctx.font = '30px sans-serif';
             ctx.fillText('Camera Mock', 230, 250);
             requestAnimationFrame(draw);
        };
        draw();
        const videoTrack = canvas.captureStream(30).getVideoTracks()[0];
        stream.addTrack(videoTrack);
      }

      if (audio) {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const dst = ctx.createMediaStreamDestination();
          osc.connect(dst);
          osc.start();
          const audioTrack = dst.stream.getAudioTracks()[0];
          stream.addTrack(audioTrack);
      }
      
      return stream;
  };

  const handleError = (err: any, context: string) => {
      console.error(context, err);
      let message = "An unexpected error occurred.";
      let isPerm = false;

      if (err.name === 'NotAllowedError') {
          isPerm = true;
          if (err.message.includes('permissions policy')) {
              message = "This feature is disabled by the current browser environment (iframe).";
          } else {
              message = "Permission denied. Please allow camera/microphone access in your browser settings.";
          }
      } else if (err.name === 'NotFoundError') {
          message = "No camera or microphone found on this device.";
      } else if (err.name === 'NotReadableError') {
          message = "Camera/Microphone is already in use by another application.";
      }

      setError(message);
      setIsPermissionError(isPerm);
      toast.error(message);
      
      // If it's a critical error during start, end call
      if (status === 'calling' || status === 'ringing') {
          // Don't auto-close immediately so user can see error
      }
  };

  const setLocalStream = (stream: MediaStream) => {
      localStreamRef.current = stream;
      if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
      }
  };

  const initializePeerConnection = async () => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionRef.current = pc;

      pc.onicecandidate = (event) => {
          if (event.candidate && activeChat?.id) {
              api.sendSignal(activeChat.id, {
                  type: 'candidate',
                  candidate: event.candidate,
                  from: currentUser
              });
          }
      };

      pc.ontrack = (event) => {
          if (event.streams && event.streams[0]) {
              remoteStreamRef.current = event.streams[0];
              if (remoteVideoRef.current) {
                  remoteVideoRef.current.srcObject = event.streams[0];
              }
          }
      };

      pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'disconnected') {
              setStatus('reconnecting');
          } else if (pc.connectionState === 'connected') {
              setStatus('connected');
          } else if (pc.connectionState === 'failed') {
              setError("Call connection failed");
              setStatus('ended');
          }
      };
  };

  const startSignalLoop = () => {
      if (signalIntervalRef.current) clearInterval(signalIntervalRef.current);
      
      signalIntervalRef.current = setInterval(async () => {
          try {
              const signals = await api.getSignals(currentUser.id);
              if (!signals) return;

              for (const sig of signals) {
                  if (sig.from?.id !== activeChat?.id) continue;

                  if (sig.type === 'answer' && peerConnectionRef.current?.signalingState !== 'stable') {
                      await peerConnectionRef.current?.setRemoteDescription(new RTCSessionDescription(sig.sdp));
                  } else if (sig.type === 'candidate' && sig.candidate) {
                      const candidate = new RTCIceCandidate(sig.candidate);
                      if (peerConnectionRef.current?.remoteDescription) {
                          await peerConnectionRef.current?.addIceCandidate(candidate);
                      } else {
                          pendingCandidates.current.push(candidate);
                      }
                  } else if (sig.type === 'bye') {
                      handleEndCall();
                  }
              }
          } catch (e) {
              console.error("Signal loop error", e);
          }
      }, 1000);
  };

  const startCall = async () => {
    setStatus('calling');
    await initializePeerConnection();

    try {
        let stream;
        try {
             stream = await navigator.mediaDevices.getUserMedia({ 
                video: isCameraOn, 
                audio: true 
            });
        } catch (e) {
            console.warn("Falling back to mock stream", e);
            stream = getMockMediaStream(isCameraOn, true);
        }
        
        setLocalStream(stream);
        stream.getTracks().forEach(track => {
            peerConnectionRef.current?.addTrack(track, stream);
        });

        const offer = await peerConnectionRef.current?.createOffer();
        await peerConnectionRef.current?.setLocalDescription(offer);

        if (activeChat?.id) {
            api.sendSignal(activeChat.id, {
                type: 'offer',
                sdp: offer,
                from: currentUser,
                isVideo: isCameraOn
            });
        }
        
        startSignalLoop();

    } catch (err) {
        handleError(err, "Start call error");
    }
  };

  const handleAcceptCall = async () => {
      setStatus('connected');
      await initializePeerConnection();
      
      // Get local stream
      try {
          let stream;
          try {
             stream = await navigator.mediaDevices.getUserMedia({ 
                video: isCameraOn, 
                audio: true 
             });
          } catch (e) {
             console.warn("Falling back to mock stream", e);
             stream = getMockMediaStream(isCameraOn, true);
          }

          setLocalStream(stream);
          stream.getTracks().forEach(track => {
              peerConnectionRef.current?.addTrack(track, stream);
          });
      } catch (err) {
          handleError(err, "Failed to get local media");
          // Try audio only fallback if video failed
          if (isCameraOn) {
              try {
                  const audioStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
                  setLocalStream(audioStream);
                  setIsCameraOn(false);
                  audioStream.getTracks().forEach(track => peerConnectionRef.current?.addTrack(track, audioStream));
                  setError(null); // Clear error if fallback worked
              } catch (audioErr) {
                   // Fallback to mock audio
                   const mockStream = getMockMediaStream(false, true);
                   setLocalStream(mockStream);
                   setIsCameraOn(false);
                   mockStream.getTracks().forEach(track => peerConnectionRef.current?.addTrack(track, mockStream));
                   setError(null);
              }
          }
      }

      // Set remote description from offer
      try {
          if (incomingCallSignal.sdp) {
              await peerConnectionRef.current?.setRemoteDescription(new RTCSessionDescription(incomingCallSignal.sdp));
              
              // Process initial signals
              for (const sig of initialSignals) {
                  if (sig.type === 'candidate' && sig.candidate) {
                       const candidate = new RTCIceCandidate(sig.candidate);
                       await peerConnectionRef.current?.addIceCandidate(candidate);
                  }
              }

              const answer = await peerConnectionRef.current?.createAnswer();
              await peerConnectionRef.current?.setLocalDescription(answer);
              
              api.sendSignal(activeChat!.id!, {
                  type: 'answer',
                  sdp: answer,
                  from: currentUser
              });
          }
      } catch (err) {
          console.error("Error handling offer", err);
          setError("Connection failed");
      }
      
      startSignalLoop();
  };

  const replaceVideoTrack = (newTrack: MediaStreamTrack) => {
      if (peerConnectionRef.current) {
          const sender = peerConnectionRef.current.getSenders().find(s => s.track?.kind === 'video');
          if (sender) {
              sender.replaceTrack(newTrack);
          }
      }
  };

  const toggleScreenShare = async () => {
      if (isScreenSharing) {
          if (screenStreamRef.current) {
              screenStreamRef.current.getTracks().forEach(track => track.stop());
          }
          setIsScreenSharing(false);
          
          try {
             const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
             setLocalStream(stream);
             replaceVideoTrack(stream.getVideoTracks()[0]);
          } catch(err) {
             handleError(err, "Revert to camera error");
          }
      } else {
          try {
              let stream;
              try {
                  stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
              } catch (e) {
                   console.warn("Screen share not allowed, using mock", e);
                   stream = getMockMediaStream(true, false);
              }
              
              screenStreamRef.current = stream;
              setIsScreenSharing(true);
              
              stream.getVideoTracks()[0].onended = () => {
                  toggleScreenShare(); 
              };

              if (localVideoRef.current) {
                  localVideoRef.current.srcObject = stream;
              }
              replaceVideoTrack(stream.getVideoTracks()[0]);
          } catch (err) {
              handleError(err, "Screen share error");
          }
      }
  };

  const cleanup = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (peerConnectionRef.current) {
        if (status === 'connected' && activeChat?.id) {
            api.sendSignal(activeChat.id, { type: 'bye', from: currentUser });
        }
        peerConnectionRef.current.close();
    }
    if (signalIntervalRef.current) clearInterval(signalIntervalRef.current);
    
    setStatus('ended');
    setDuration(0);
    setError(null);
    setIsScreenSharing(false);
  };

  const handleEndCall = () => {
      cleanup();
      onClose();
  };

  const toggleCamera = async () => {
      const newState = !isCameraOn;
      setIsCameraOn(newState);
      if (localStreamRef.current) {
          localStreamRef.current.getVideoTracks().forEach(track => {
             track.enabled = newState;
          });
      }
  };

  const toggleMic = () => {
      const newState = !isMicOn;
      setIsMicOn(newState);
      if (localStreamRef.current) {
          localStreamRef.current.getAudioTracks().forEach(track => {
              track.enabled = newState;
          });
      }
  };

  useEffect(() => {
    if (isOpen && activeChat?.id) {
      if (incomingCallSignal) {
        setStatus('ringing');
      } else {
        startCall();
      }
    } else {
      cleanup();
    }
    return () => cleanup();
  }, [isOpen, activeChat]);

  useEffect(() => {
    let interval: any;
    if (status === 'connected') {
      interval = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [status]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen || !activeChat) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm"
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          className="relative flex h-[80vh] w-[90vw] max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#1E1E1E] shadow-2xl border border-[#333]"
        >
          {/* Main Content */}
          <div className="relative flex-1 bg-[#121212] flex items-center justify-center overflow-hidden">
             
             {/* Remote Video */}
             <video 
                ref={remoteVideoRef} 
                autoPlay 
                playsInline
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                    status === 'connected' ? 'opacity-100' : 'opacity-0'
                }`}
             />

             {/* Placeholder/Status Overlay */}
             {(status !== 'connected' || !remoteStreamRef.current) && (
                 <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#181818] z-10">
                    <Avatar 
                      src={activeChat.avatar} 
                      name={activeChat.name}
                      size="xl" 
                      className="h-32 w-32 border-4 border-[#2A2A2A] shadow-xl mb-6"
                    />
                    <h2 className="text-3xl font-bold text-white">{activeChat.name}</h2>
                    <p className="mt-2 text-xl font-medium text-[#B0B0B0] animate-pulse">
                        {status === 'ringing' ? 'Incoming Call...' : 
                         status === 'calling' ? 'Calling...' : 
                         status === 'reconnecting' ? 'Reconnecting...' : 
                         formatDuration(duration)}
                    </p>
                    
                    {status === 'ringing' && (
                        <div className="flex gap-8 mt-12">
                            <button 
                                onClick={handleEndCall}
                                className="flex flex-col items-center gap-2 group"
                            >
                                <div className="h-16 w-16 rounded-full bg-red-500 flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform">
                                    <PhoneOff size={32} />
                                </div>
                                <span className="text-sm text-gray-400">Decline</span>
                            </button>
                            <button 
                                onClick={handleAcceptCall}
                                className="flex flex-col items-center gap-2 group"
                            >
                                <div className="h-16 w-16 rounded-full bg-green-500 flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform">
                                    <Phone size={32} fill="currentColor" />
                                </div>
                                <span className="text-sm text-gray-400">Accept</span>
                            </button>
                        </div>
                    )}
                 </div>
             )}
             
             {/* Error Message */}
             {error && (
                 <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-[#121212]/90 border border-red-500/50 backdrop-blur-md text-white px-6 py-4 rounded-xl z-50 flex flex-col items-center gap-2 shadow-2xl max-w-sm text-center">
                     <AlertTriangle className="text-red-500" size={32} />
                     <p className="text-sm font-medium">{error}</p>
                     {isPermissionError && (
                         <p className="text-xs text-[#7F8C8D]">
                            If you are in a preview environment, try opening the app in a new tab.
                         </p>
                     )}
                     <button 
                        onClick={() => setError(null)}
                        className="mt-2 text-xs text-[#4F6EF7] hover:underline"
                     >
                        Dismiss
                     </button>
                 </div>
             )}

             {/* Local Video (PiP) */}
             {status !== 'ringing' && (isCameraOn || isScreenSharing) && (
                <div className="absolute bottom-6 right-6 h-48 w-64 rounded-xl overflow-hidden shadow-2xl border-2 border-[#2A2A2A] bg-black z-20">
                    <video 
                      ref={localVideoRef} 
                      autoPlay 
                      muted 
                      playsInline
                      className="h-full w-full object-cover"
                    />
                </div>
             )}
            
            {/* Top Bar */}
            <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-6 bg-gradient-to-b from-black/80 to-transparent z-20">
               <div className="flex items-center gap-2 text-white/90">
                  {status === 'connected' && <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />}
                  <span className="text-sm font-medium tracking-wide">
                      {status === 'connected' ? formatDuration(duration) : 'End-to-end Encrypted'}
                  </span>
               </div>
               <button onClick={onClose} className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20 backdrop-blur-md">
                  <Users size={20} />
               </button>
            </div>
          </div>

          {/* Controls Bar - Hide during incoming ring */}
          {status !== 'ringing' && (
              <div className="flex items-center justify-center gap-6 bg-[#1E1E1E] p-6 z-20 border-t border-[#333]">
                 <button 
                    onClick={toggleMic}
                    className={`rounded-full p-4 transition-all duration-200 ${
                      isMicOn ? 'bg-[#2A2A2A] text-white hover:bg-[#333]' : 'bg-white text-black'
                    }`}
                    title={isMicOn ? "Mute" : "Unmute"}
                 >
                    {isMicOn ? <Mic size={24} /> : <MicOff size={24} />}
                 </button>
                 
                 <button 
                    onClick={toggleCamera}
                    className={`rounded-full p-4 transition-all duration-200 ${
                      isCameraOn ? 'bg-[#2A2A2A] text-white hover:bg-[#333]' : 'bg-white text-black'
                    }`}
                    title={isCameraOn ? "Turn Camera Off" : "Turn Camera On"}
                 >
                    {isCameraOn ? <VideoIcon size={24} /> : <VideoOff size={24} />}
                 </button>

                 <button 
                    onClick={toggleScreenShare}
                    className={`rounded-full p-4 transition-all duration-200 ${
                      isScreenSharing ? 'bg-green-500 text-white' : 'bg-[#2A2A2A] text-white hover:bg-[#333]'
                    }`}
                    title="Share Screen"
                 >
                    {isScreenSharing ? <MonitorOff size={24} /> : <Monitor size={24} />}
                 </button>

                 <button 
                    onClick={handleEndCall}
                    className="rounded-full bg-[#EF4444] p-4 text-white hover:bg-[#DC2626] shadow-lg shadow-red-500/20 transform hover:scale-105 transition-all duration-200"
                    title="End Call"
                 >
                    <PhoneOff size={32} />
                 </button>
              </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};