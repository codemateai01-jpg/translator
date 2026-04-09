const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const SarvamAPI = require('./src/sarvam');

const app = express();
const allowedOrigin = process.env.FRONTEND_URL || '*';

// Health check endpoint for diagnostics
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        env: {
            SARVAM_API_KEY: process.env.SARVAM_API_KEY ? 'Present (Hidden)' : 'MISSING',
            FRONTEND_URL: process.env.FRONTEND_URL || 'Not Set'
        }
    });
});

app.use(cors({
    origin: allowedOrigin,
    credentials: true
}));

const server = http.createServer(app);
const io = new Server(server, { 
    cors: { 
        origin: allowedOrigin,
        methods: ["GET", "POST"],
        credentials: true
    } 
});

const TMP_DIR = path.join(__dirname, 'tmp');
if (!fs.existsSync(TMP_DIR)) {
    fs.mkdirSync(TMP_DIR);
}

io.on('connection', (socket) => {
    console.log(`[Socket] New connection: ${socket.id}`);
    
    // Config local to this socket connection
    let config = {
        sourceLang: 'hi-IN',
        targetLang: 'ta-IN',
        role: 'agent'
    };

    socket.on('start-session', (sessionConfig) => {
        config = { ...config, ...sessionConfig };
        console.log(`[Config Update] Socket ${socket.id} (${config.role}): ${config.sourceLang} → ${config.targetLang}`);
        socket.emit('session-ready');
    });

    socket.on('audio-packet', async (audioChunk) => {
        const id = uuidv4().substring(0, 8);
        const tempFilePath = path.join(TMP_DIR, `chunk_${config.role}_${id}.wav`);
        
        try {
            fs.writeFileSync(tempFilePath, audioChunk);

            // 1. STT
            const transcript = await SarvamAPI.transcribeAudio(tempFilePath);
            
            if (transcript && transcript.trim().length > 1) {
                console.log(`[${config.role}] RECV (${config.sourceLang}): "${transcript}"`);
                socket.emit('stt-result', transcript);

                // 2. Translate
                const translatedText = await SarvamAPI.translateText(transcript, config.sourceLang, config.targetLang);
                console.log(`[${config.role}] X-LATE (${config.targetLang}): "${translatedText}"`);
                socket.emit('translation-result', translatedText);

                // 3. TTS
                const audioBase64 = await SarvamAPI.generateSpeech(translatedText, config.targetLang);
                if (audioBase64) {
                    console.log(`[${config.role}] SEND AUDIO → Others`);
                    socket.broadcast.emit('translated-audio', {
                        from: config.role,
                        audio: audioBase64,
                        text: translatedText
                    });
                }
            }
        } catch (error) {
            console.error(`[${config.role}] Pipeline Error:`, error.message);
        } finally {
            if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
        }
    });

    socket.on('disconnect', () => {
        console.log(`[Socket] Disconnected: ${socket.id} (${config.role})`);
    });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
    console.log(`Sarvam Translation Signaling Server running on port ${PORT}`);
});
