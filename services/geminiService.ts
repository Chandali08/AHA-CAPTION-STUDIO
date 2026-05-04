
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Caption } from "../types";

// Defined as a plain object for use with responseSchema in generateContent call
const captionSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      start: { type: Type.NUMBER, description: "Start time in seconds" },
      end: { type: Type.NUMBER, description: "End time in seconds" },
      text: { type: Type.STRING, description: "The caption text" },
      confidence: { type: Type.NUMBER, description: "Confidence score between 0 and 1" }
    },
    required: ["start", "end", "text"]
  }
};

/**
 * Utility to extract and repair JSON from a potentially malformed or truncated string.
 */
const extractAndRepairJSON = (text: string): any[] => {
  let cleaned = text.trim();
  
  // Remove markdown code blocks if present
  cleaned = cleaned.replace(/^```json\s*/, '').replace(/```$/, '').trim();

  // Find the first [ and last ]
  const firstBracket = cleaned.indexOf('[');
  const lastBracket = cleaned.lastIndexOf(']');

  if (firstBracket !== -1 && lastBracket !== -1) {
    const candidate = cleaned.substring(firstBracket, lastBracket + 1);
    try {
      return JSON.parse(candidate);
    } catch (e) {
      console.warn("Standard parse failed, attempting truncation repair...");
    }
  }

  // If standard parse fails, it might be truncated. 
  try {
    const arrayContent = firstBracket !== -1 ? cleaned.substring(firstBracket + 1) : cleaned;
    const items = [];
    let bracketCount = 0;
    let startIndex = -1;
    let inString = false;

    for (let i = 0; i < arrayContent.length; i++) {
      const char = arrayContent[i];
      if (char === '"' && arrayContent[i-1] !== '\\') inString = !inString;
      if (inString) continue;

      if (char === '{') {
        if (bracketCount === 0) startIndex = i;
        bracketCount++;
      } else if (char === '}') {
        bracketCount--;
        if (bracketCount === 0 && startIndex !== -1) {
          try {
            const obj = JSON.parse(arrayContent.substring(startIndex, i + 1));
            items.push(obj);
          } catch (e) { /* skip malformed object */ }
        }
      }
    }
    if (items.length > 0) return items;
  } catch (e) {
    console.error("Deep repair failed:", e);
  }

  return [];
};

export const transcribeAudio = async (audioBase64: string, signal?: AbortSignal): Promise<Caption[]> => {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // Always use {apiKey: process.env.API_KEY} for GoogleGenAI initialization
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'audio/wav',
              data: audioBase64
            }
          },
          {
            text: "Transcribe this audio into subtitles. Return a JSON array of objects with start (seconds), end (seconds), text, and a confidence score (0-1). Keep segments concise and readable. Use the provided schema exactly."
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: captionSchema,
        temperature: 0.1,
      }
    });

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    // Extract text output from response using the .text property (not a method)
    const jsonText = response.text || "[]";
    const parsed = extractAndRepairJSON(jsonText);
    
    return parsed.map((c: any, index: number) => ({
      id: `caption-${index}-${Date.now()}`,
      start: typeof c.start === 'number' ? c.start : 0,
      end: typeof c.end === 'number' ? c.end : 0,
      text: String(c.text || ""),
      confidence: typeof c.confidence === 'number' ? c.confidence : 1.0
    }));

  } catch (error) {
    if (signal?.aborted || (error as any).name === 'AbortError') {
        throw new DOMException('Aborted', 'AbortError');
    }
    console.error("Transcription Error:", error);
    throw new Error("Failed to transcribe audio.");
  }
};

export const translateCaptions = async (captions: Caption[], targetLanguage: string, signal?: AbortSignal): Promise<Caption[]> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  try {
    const BATCH_SIZE = 4;
    const allTranslated: Caption[] = [];

    for (let i = 0; i < captions.length; i += BATCH_SIZE) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

      const batch = captions.slice(i, i + BATCH_SIZE);
      
      try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: {
              parts: [{
                text: `Translate the 'text' property of these JSON objects to ${targetLanguage}. Return only the JSON array. Do not modify timestamps or IDs.\n\n${JSON.stringify(batch)}`
              }]
            },
            config: {
              responseMimeType: "application/json",
              responseSchema: captionSchema,
              temperature: 0.1,
            }
          });

        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        // Extract text output from response using the .text property (not a method)
        const jsonText = response.text || "[]";
        const parsed = extractAndRepairJSON(jsonText);
        
        if (Array.isArray(parsed) && parsed.length > 0) {
            parsed.forEach((translatedItem, idx) => {
              if (batch[idx]) {
                allTranslated.push({
                  ...batch[idx],
                  text: translatedItem.text || batch[idx].text
                });
              }
            });
        } else {
            allTranslated.push(...batch);
        }
      } catch (batchError) {
          if (signal?.aborted) throw batchError;
          console.error(`Error translating batch at index ${i}:`, batchError);
          allTranslated.push(...batch);
      }
    }
    
    return allTranslated;

  } catch (error: any) {
    if (error.name === 'AbortError' || error.message === 'Aborted') {
        throw error;
    }
    console.error("Translation Error:", error);
    throw new Error("Failed to translate captions.");
  }
};

export const generateSpeech = async (text: string, targetLanguage?: string, signal?: AbortSignal): Promise<string> => {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // Always use {apiKey: process.env.API_KEY} for GoogleGenAI initialization
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  try {
    if (!text || text.trim().length === 0) {
      throw new Error("Cannot generate speech from empty text.");
    }

    const cleanText = text
      .replace(/[\n\r\t]/g, ' ')
      .replace(/[^\p{L}\p{N}\p{P}\p{Z}]/gu, '') 
      .substring(0, 400); 

    // We can provide contextual information to the TTS model about the language
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ 
        parts: [{ 
          text: `Language: ${targetLanguage || 'Auto'}\nText: ${cleanText}`
        }] 
      }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: "Kore" 
            }
          }
        },
      },
    });

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const candidate = response.candidates?.[0];
    const part = candidate?.content?.parts?.[0];

    // Access audio data from inlineData property
    const base64Audio = part?.inlineData?.data;
    if (!base64Audio) {
      if (part?.text) {
        throw new Error(`AI Refusal: ${part.text}`);
      }
      throw new Error(`TTS failed with status: ${candidate?.finishReason || 'NO_DATA'}`);
    }
    
    return base64Audio;
  } catch (error: any) {
    if (signal?.aborted || (error as any).name === 'AbortError') {
        throw new DOMException('Aborted', 'AbortError');
    }
    console.error("TTS Execution Error:", error);
    throw new Error(error.message || "Failed to generate audio stream.");
  }
};
