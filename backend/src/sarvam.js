const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const SARVAM_API_KEY = process.env.SARVAM_API_KEY;
const API_BASE = 'https://api.sarvam.ai';

const getHeaders = (extraHeaders = {}) => ({
    'api-subscription-key': SARVAM_API_KEY,
    ...extraHeaders
});

class SarvamAPI {
    /**
     * Translates audio to text in the original language using saaras:v3
     */
    static async transcribeAudio(filePath) {
        if (!SARVAM_API_KEY) throw new Error("SARVAM_API_KEY is not set.");
        
        try {
            const formData = new FormData();
            formData.append('file', fs.createReadStream(filePath));
            formData.append('model', 'saaras:v3');
            formData.append('mode', 'transcribe');
            
            const response = await axios.post(`${API_BASE}/speech-to-text`, formData, {
                headers: getHeaders(formData.getHeaders())
            });
            
            return response.data.transcript || "";
        } catch (error) {
            console.error("Sarvam STT Error:", error.response?.data || error.message);
            return "";
        }
    }

    /**
     * Translates text from source language to target language.
     * Note: Assumes standard Sarvam translate API structure.
     */
    static async translateText(text, sourceLang, targetLang) {
        if (!SARVAM_API_KEY) return text; // Fallback
        if (!text || text.trim() === "") return "";

        try {
            const response = await axios.post(`${API_BASE}/translate`, {
                input: text,
                source_language_code: sourceLang,
                target_language_code: targetLang,
                speaker_gender: "male",
                model: "mayura:v1"
            }, {
                headers: getHeaders({ 'Content-Type': 'application/json' })
            });
            
            return response.data.translated_text || text;
        } catch (error) {
            console.error("Sarvam Translate Error:", error.response?.data || error.message);
            return text;
        }
    }

    /**
     * Generates speech from translated text.
     */
    static async generateSpeech(text, targetLang) {
        if (!SARVAM_API_KEY) return null;
        if (!text || text.trim() === "") return null;

        try {
            const response = await axios.post(`${API_BASE}/text-to-speech`, {
                inputs: [text],
                target_language_code: targetLang,
                speaker: "anushka",
                pitch: 0,
                pace: 1.0,
                loudness: 1.5,
                speech_sample_rate: 16000,
                enable_preprocessing: true,
                model: "bulbul:v2"
            }, {
                headers: getHeaders({ 'Content-Type': 'application/json' })
            });
            
            // Expected to return base64 audio string or byte stream.
            return response.data.audios?.[0] || null;
        } catch (error) {
            console.error("Sarvam TTS Error:", error.response?.data || error.message);
            return null;
        }
    }
}

module.exports = SarvamAPI;
