import { useState, useEffect, useRef, type FC } from 'react';
import { Mic, MicOff, User, Volume2, Loader2, Play } from 'lucide-react';
import { io, Socket } from 'socket.io-client';

interface TranslatorPanelProps {
  role: 'agent' | 'customer';
  onExit: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'self' | 'other';
  originalText?: string;
  translatedText: string;
}

const TranslatorPanel: FC<TranslatorPanelProps> = ({ role, onExit }) => {
  // Use session state to handle browser audio block
  const [sessionStarted, setSessionStarted] = useState(false);
  const [sourceLang, setSourceLang] = useState(role === 'agent' ? 'hi-IN' : 'ta-IN');
  const [targetLang, setTargetLang] = useState(role === 'agent' ? 'ta-IN' : 'hi-IN');
  const [isRecording, setIsRecording] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<'idle' | 'listening' | 'processing' | 'speaking'>('idle');
  
  const socketRef = useRef<Socket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chunkIntervalRef = useRef<any>(null);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Persistent Socket Connection
  useEffect(() => {
    // FORCE connection to Render to fix production issues
    const serverUrl = 'https://translator-4-fsn0.onrender.com';
    console.log('Connecting to server:', serverUrl);
    const socket = io(serverUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to translation server');
      socket.emit('start-session', { sourceLang, targetLang, role });
    });

    socket.on('stt-result', (text: string) => {
      console.log('STT:', text);
      setStatus('processing');
    });

    socket.on('translation-result', (text: string) => {
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        sender: 'self',
        translatedText: text
      }]);
      setStatus('idle');
    });

    socket.on('translated-audio', (data: { from: string, audio: string, text: string }) => {
      if (data.from !== role) {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          sender: 'other',
          originalText: 'Receiving translation...',
          translatedText: data.text
        }]);
        setStatus('speaking');
        playAudio(data.audio);
      }
    });

    return () => {
      socket.disconnect();
      stopRecordingSession();
    };
  }, []); // Only once on mount

  // Update session config whenever settings change
  useEffect(() => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('start-session', { sourceLang, targetLang, role });
    }
  }, [sourceLang, targetLang, role]);

  const playAudio = async (base64Audio: string) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const audioCtx = audioContextRef.current;
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      
      const audioData = atob(base64Audio);
      const arrayBuffer = new ArrayBuffer(audioData.length);
      const view = new Uint8Array(arrayBuffer);
      for (let i = 0; i < audioData.length; i++) {
        view[i] = audioData.charCodeAt(i);
      }
      
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioCtx.destination);
      source.onended = () => setStatus('idle');
      source.start(0);
    } catch (err) {
      console.error("Audio Playback Error:", err);
      setStatus('idle');
    }
  };

  const startContinuousRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setIsRecording(true);
      setStatus('listening');

      const createRecorder = () => {
        const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        let chunks: Blob[] = [];
        
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => {
          if (chunks.length > 0 && socketRef.current) {
            const blob = new Blob(chunks, { type: 'audio/webm' });
            socketRef.current.emit('audio-packet', blob);
          }
        };
        
        recorder.start();
        return recorder;
      };

      mediaRecorderRef.current = createRecorder();

      // Recursive slicing every 3.5 seconds for natural flow
      chunkIntervalRef.current = setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
          mediaRecorderRef.current = createRecorder();
        }
      }, 3500);

    } catch (err) {
      console.error('Mic access denied:', err);
      setIsRecording(false);
    }
  };

  const stopRecordingSession = () => {
    if (chunkIntervalRef.current) clearInterval(chunkIntervalRef.current);
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setStatus('idle');
  };

  const languageOptions = [
    { code: 'hi-IN', label: 'Hindi' },
    { code: 'ta-IN', label: 'Tamil' },
    { code: 'te-IN', label: 'Telugu' },
    { code: 'kn-IN', label: 'Kannada' },
    { code: 'bn-IN', label: 'Bengali' },
    { code: 'gu-IN', label: 'Gujarati' },
    { code: 'mr-IN', label: 'Marathi' },
    { code: 'en-IN', label: 'English' }
  ];

  if (!sessionStarted) {
    return (
      <div className="app-container">
        <div className="glass-panel" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
          <h2 className="title" style={{ fontSize: '2rem', marginBottom: '1rem' }}>Ready to Start?</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
            Click below to enable audio and join the {role} session.
          </p>
          <button 
            className="mic-btn recording" 
            style={{ width: '200px', height: '60px', borderRadius: '12px' }}
            onClick={() => setSessionStarted(true)}
          >
            <Play style={{ marginRight: '10px' }} /> Start Session
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div className="glass-panel">
        <div className="header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="badge">{role === 'agent' ? 'Agent Mode' : 'Customer Mode'}</div>
            <h1 className="title" style={{ fontSize: '1.2rem' }}>Aitel Translator</h1>
          </div>
          
          <div className="language-selector">
            <User size={16} />
            <select className="select-input" value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
              {languageOptions.map(opt => <option key={`src-${opt.code}`} value={opt.code}>{opt.label}</option>)}
            </select>
            <span style={{ color: 'var(--text-secondary)' }}>→</span>
            <select className="select-input" value={targetLang} onChange={(e) => setTargetLang(e.target.value)}>
              {languageOptions.map(opt => <option key={`tgt-${opt.code}`} value={opt.code}>{opt.label}</option>)}
            </select>
            <button onClick={onExit} style={{ background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.8rem' }}>Exit</button>
          </div>
        </div>

        <div className="transcript-area">
          {messages.map(msg => (
            <div key={msg.id} className={`message ${msg.sender}`}>
              <div className="message-bubble">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {msg.sender === 'other' && <Volume2 size={14} />}
                  {msg.translatedText}
                </div>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        <div className="controls" style={{ flexDirection: 'column', gap: '10px' }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
            {status === 'listening' && <><div className="pulse-dot" /> Listening...</>}
            {status === 'processing' && <><Loader2 className="animate-spin" size={14} /> Translating...</>}
            {status === 'speaking' && <><Volume2 size={14} /> Customer is hearing you...</>}
          </div>
          
          <button 
            className={`mic-btn ${isRecording ? 'recording' : ''}`}
            onClick={isRecording ? stopRecordingSession : startContinuousRecording}
          >
            {isRecording ? <Mic /> : <MicOff />}
          </button>
          <p style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
            {isRecording ? 'Mic is LIVE - Speak naturally' : 'Click to turn mic ON'}
          </p>
        </div>
      </div>

      <style>{`
        .pulse-dot {
          width: 8px;
          height: 8px;
          background: var(--danger);
          border-radius: 50%;
          animation: pulse-ring 1.25s cubic-bezier(0.215, 0.61, 0.355, 1) infinite;
        }
        @keyframes pulse-ring {
          0% { transform: scale(.33); }
          80%, 100% { opacity: 0; }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default TranslatorPanel;
