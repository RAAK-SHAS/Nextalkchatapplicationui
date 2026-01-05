import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Users, MessageSquare } from 'lucide-react';
import { Avatar } from './ui/Avatar';
import { Button } from './ui/Button';

interface CallModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeChat: {
    name: string;
    avatar: string;
    isGroup?: boolean;
  } | undefined;
  isVideo?: boolean;
}

export const CallModal: React.FC<CallModalProps> = ({ isOpen, onClose, activeChat, isVideo = false }) => {
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(isVideo);
  const [status, setStatus] = useState<'calling' | 'connected' | 'ended'>('calling');
  const [duration, setDuration] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStatus('calling');
      setDuration(0);
      
      // Simulate connection after 2 seconds
      const timer = setTimeout(() => {
        setStatus('connected');
      }, 2000);

      // Try to get media stream if video is on
      if (isVideo && navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia({ video: true, audio: true })
          .then(stream => {
            streamRef.current = stream;
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
            }
          })
          .catch(err => console.error("Error accessing media devices:", err));
      }

      return () => {
        clearTimeout(timer);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
        }
      };
    }
  }, [isOpen, isVideo]);

  useEffect(() => {
    let interval: any;
    if (status === 'connected') {
      interval = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach(track => {
        track.enabled = isCameraOn;
      });
    }
  }, [isCameraOn]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach(track => {
        track.enabled = isMicOn;
      });
    }
  }, [isMicOn]);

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
          className="relative flex h-[80vh] w-[90vw] max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#1E1E1E] shadow-2xl"
        >
          {/* Main Content */}
          <div className="relative flex-1 bg-[#121212]">
             {/* Local Video (Self View) */}
             {isCameraOn && (
                <video 
                  ref={videoRef} 
                  autoPlay 
                  muted 
                  playsInline
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
             )}
            
            {/* User Info Overlay */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
               <div className="flex flex-col items-center gap-4">
                  <div className="relative">
                    <Avatar 
                      src={activeChat.avatar} 
                      size="xl" 
                      className="h-32 w-32 border-4 border-[#2A2A2A] shadow-xl"
                    />
                    {status === 'connected' && (
                       <div className="absolute bottom-2 right-2 h-6 w-6 rounded-full bg-[#2ECC71] ring-4 ring-[#1E1E1E]" />
                    )}
                  </div>
                  <div className="text-center">
                     <h2 className="text-2xl font-bold text-white">{activeChat.name}</h2>
                     <p className="mt-2 text-lg text-[#B0B0B0]">
                        {status === 'calling' ? 'Calling...' : formatDuration(duration)}
                     </p>
                  </div>
               </div>
            </div>

            {/* Top Bar */}
            <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-6 bg-gradient-to-b from-black/50 to-transparent">
               <div className="flex items-center gap-2 text-white/80">
                  <Users size={16} />
                  <span className="text-sm font-medium">End-to-end Encrypted</span>
               </div>
               <button onClick={onClose} className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20">
                  <Users size={20} />
               </button>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="flex items-center justify-center gap-6 bg-[#1E1E1E] p-8 pb-10">
             <button 
                onClick={() => setIsMicOn(!isMicOn)}
                className={`rounded-full p-4 transition-all ${
                  isMicOn ? 'bg-[#2A2A2A] text-white hover:bg-[#333]' : 'bg-white text-black'
                }`}
             >
                {isMicOn ? <Mic size={24} /> : <MicOff size={24} />}
             </button>
             
             <button 
                onClick={() => setIsCameraOn(!isCameraOn)}
                className={`rounded-full p-4 transition-all ${
                  isCameraOn ? 'bg-[#2A2A2A] text-white hover:bg-[#333]' : 'bg-white text-black'
                }`}
             >
                {isCameraOn ? <Video size={24} /> : <VideoOff size={24} />}
             </button>

             <button 
                onClick={onClose}
                className="rounded-full bg-[#EF4444] p-4 text-white hover:bg-[#DC2626] shadow-lg shadow-red-500/20 transform hover:scale-110 transition-all"
             >
                <PhoneOff size={32} />
             </button>
             
             <button 
                className="rounded-full bg-[#2A2A2A] p-4 text-white hover:bg-[#333]"
             >
                <MessageSquare size={24} />
             </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
