const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const OpenAI = require('openai');

// Persistent Logging for Debugging Hangs
const logFile = path.join(__dirname, 'backend_ocr.log');
const log = (msg) => {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${msg}\n`;
  fs.appendFileSync(logFile, line);
  console.log(msg);
};

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Available Models to try in order of preference
const GEMINI_MODELS = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-latest'];
const OPENAI_MODEL = 'gpt-4o-mini';

/**
 * Runs PaddleOCR via Python bridge
 * @param {string} imageSource - Base64 image data
 */
const runPaddleOCR = (imageSource) => {
  return new Promise((resolve, reject) => {
    // Path to the python bridge script
    const bridgePath = path.join(__dirname, 'paddle_ocr_bridge.py');

    log(`[RUN] Spawning PaddleOCR bridge...`);
    const pythonProcess = spawn('python', [bridgePath], {
      env: {
        ...process.env,
        'PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK': 'True' // Still good for generic safety
      }
    });

    let stdoutData = '';
    let stderrData = '';

    // Set a timeout (60s)
    const timeout = setTimeout(() => {
      pythonProcess.kill();
      reject(new Error('PaddleOCR process timed out (60s)'));
    }, 60000);

    pythonProcess.stdout.on('data', (data) => {
      stdoutData += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
      const msg = data.toString();
      stderrData += msg;
      log(`[PYTHON-STDERR] ${msg.trim()}`);
    });

    pythonProcess.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0 && code !== null) {
        return reject(new Error(`PaddleOCR process exited with code ${code}: ${stderrData}`));
      }
      try {
        if (!stdoutData.trim()) {
          return reject(new Error('PaddleOCR returned empty output'));
        }
        const result = JSON.parse(stdoutData.trim());
        if (result.success) {
          resolve(result);
        } else {
          reject(new Error(result.error || 'PaddleOCR failed'));
        }
      } catch (e) {
        reject(new Error(`Failed to parse PaddleOCR output: ${e.message}`));
      }
    });

    // Write image data to stdin and close it
    log(`[RUN] Piping ${imageSource.length} bytes to stdin...`);
    pythonProcess.stdin.write(imageSource);
    pythonProcess.stdin.end();
    log(`[RUN] stdin closed.`);

    pythonProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(new Error(`Failed to start PaddleOCR process: ${err.message}`));
    });
  });
};

/**
 * Definitive OCR Service with Bulletproof Fallback
 */

const runOpenAIParsing = async (text, type = 'challan') => {
  log(`[SYSTEM] Starting OpenAI Parsing for ${type}...`);
  try {
    if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === 'your_openai_api_key_here') {
      throw new Error('OpenAI API Key not configured');
    }

    const prompt = type === 'challan' ?
      `EXTRACT DATA FROM THE PROVIDED TEXT INTO JSON format. 
       Fields:
       - vehicleNo (Indian plate format if found)
       - vendorName (Transporter/Vendor name)
       - cargoDescription (Items/Goods listed)
       - totalWeight (Numeric weight with units)
       - destination (Delivery location/Warehouse)
       - declaredLoad (One of: FULL, HALF, EMPTY)
       
       Extraction Rules:
       1. EXTRACT ONLY what is explicitly mentioned in the text.
       2. If a field is not found or is ambiguous, use "Not Found" or null.
       3. NEVER invent data or use placeholders like "Warehouse WH-001".
       Return ONLY JSON.` :
      `Extract Indian vehicle plate number as JSON: {"vehicleNo": "..."}. Use "Not Found" if no plate is visible.`;

    const response = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        { role: "system", content: "You are a helpful assistant that extracts structured data from OCR text." },
        { role: "user", content: `${prompt}\n\nOCRT TEXT:\n${text}` }
      ],
      response_format: { type: "json_object" }
    });

    const content = response.choices[0].message.content;
    log(`[SYSTEM] OpenAI Parsing SUCCESS`);
    return JSON.parse(content);
  } catch (err) {
    log(`[SYSTEM] OpenAI Parsing failed: ${err.message}`);
    throw err;
  }
};

/**
 * Fallback Path: Uses Gemini Vision directly
 */
const runGeminiVisionOCR = async (imageSource, type = 'challan') => {
  log(`[SYSTEM] Starting Gemini Vision Fallback for ${type}...`);
  try {
    const base64Data = imageSource.includes('base64,') ? imageSource.split('base64,')[1] : imageSource;

    const part = {
      inlineData: {
        data: base64Data,
        mimeType: "image/jpeg"
      }
    };

    const prompt = type === 'challan' ?
      `EXTRACT DATA FROM THE ATTACHED IMAGE INTO JSON format.
       Fields:
       - vehicleNo (Indian plate format)
       - vendorName
       - cargoDescription
       - totalWeight
       - destination
       - declaredLoad (FULL|HALF|EMPTY)
       
       Rules:
       1. EXTRACT ONLY what is explicitly visible.
       2. If not found, use "Not Found".
       3. DO NOT use placeholders.
       Return ONLY JSON.` :
      `Extract Indian vehicle plate number as JSON: {"vehicleNo": "..."}. If not visible, use "Not Found".`;

    // Cycle through models
    for (const modelName of GEMINI_MODELS) {
      try {
        const m = genAI.getGenerativeModel({ model: modelName });
        const result = await m.generateContent([prompt, part]);
        const text = (await result.response).text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          log(`[SYSTEM] Vision Fallback SUCCESS using ${modelName}`);
          return JSON.parse(jsonMatch[0]);
        }
      } catch (err) {
        log(`[SYSTEM] Vision model ${modelName} failed: ${err.message}`);
      }
    }
    throw new Error('All AI Vision models failed or unavailable');
  } catch (err) {
    log(`[SYSTEM] Gemini Fallback CRITICAL FAILURE: ${err.message}`);
    throw err;
  }
};

/**
 * Rule-based Fallback Parser (Regex)
 */
const ruleBasedParser = (text) => {
  log(`[SYSTEM] Triggering Rule-based Regex Parser...`);
  const plateRegex = /[A-Z]{2}\s?[0-9]{2}\s?[A-Z]{1,2}\s?[0-9]{4}/;
  const weightRegex = /(\d+(\.\d+)?)\s*(kg|tons|t|pcs|boxes|liters|meters|tonnes)/i;

  const plateMatch = text.toUpperCase().match(plateRegex);
  const weightMatch = text.match(weightRegex);
  const vendor = text.split('\n')[0] || 'Unknown Vendor';

  const hasOpenAiKey = process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your_openai_api_key_here';
  const errorMsg = !hasOpenAiKey ? "Missing OpenAI API Key" : "Data Not Found in Scan";

  return {
    vehicleNo: plateMatch ? plateMatch[0].replace(/\s/g, '') : 'Not Found',
    vendorName: vendor && vendor !== "MANUAL_RETRY_REQUIRED" ? vendor.substring(0, 30) : errorMsg,
    cargoDescription: errorMsg,
    totalWeight: weightMatch ? weightMatch[0] : "Not Found",
    destination: "Not Found",
    declaredLoad: text.toUpperCase().includes('HALF') ? 'HALF' : (text.toUpperCase().includes('EMPTY') ? 'EMPTY' : 'Not Found')
  };
};

/**
 * Universal wrapper for OCR with guaranteed failover
 */
const executeOcrWithFallback = async (imageSource, type, ocrLogic) => {
  try {
    log(`[SYSTEM] Attempting Local OCR for ${type}...`);
    return await ocrLogic();
  } catch (err) {
    log(`[SYSTEM] Local/AI Path failed (${err.message}). Triggering Vision Fallback...`);
    try {
      return await runGeminiVisionOCR(imageSource, type);
    } catch (visionErr) {
      log(`[SYSTEM] Vision Fallback failed. Using Regex Parser as final safety net.`);
      return ruleBasedParser("MANUAL_RETRY_REQUIRED");
    }
  }
};

const processChallanImage = async (imageSource) => {
  return await executeOcrWithFallback(imageSource, 'challan', async () => {
    const ocrResult = await runPaddleOCR(imageSource);
    const rawText = ocrResult.full_text;
    if (!rawText) throw new Error('Empty text from Local OCR');

    // Attempt OpenAI first
    try {
      return await runOpenAIParsing(rawText, 'challan');
    } catch (openAiErr) {
      log(`[SYSTEM] OpenAI fallback to Gemini for text parsing...`);
    }

    const prompt = `Extract into JSON from: "${rawText}". Fields: vehicleNo, vendorName, cargoDescription, totalWeight, destination, declaredLoad. Return ONLY JSON.`;

    // Cycle models for text parsing
    for (const modelName of GEMINI_MODELS) {
      try {
        const m = genAI.getGenerativeModel({ model: modelName });
        const geminiResult = await m.generateContent(prompt);
        const text = (await geminiResult.response).text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) return JSON.parse(jsonMatch[0]);
      } catch (err) {
        log(`[SYSTEM] Text parsing model ${modelName} failed: ${err.message}`);
      }
    }

    return ruleBasedParser(rawText);
  });
};

const processPlateImage = async (imageSource) => {
  return await executeOcrWithFallback(imageSource, 'plate', async () => {
    const ocrResult = await runPaddleOCR(imageSource);
    const fullText = ocrResult.full_text.toUpperCase();

    // Attempt OpenAI first for structured extraction
    try {
      return await runOpenAIParsing(fullText, 'plate');
    } catch (openAiErr) {
      log(`[SYSTEM] OpenAI fallback for plate parsing...`);
    }

    const plateRegex = /[A-Z]{2}\s?[0-9]{2}\s?[A-Z]{1,2}\s?[0-9]{4}/;

    const match = fullText.match(plateRegex);
    if (match) return { vehicleNo: match[0].replace(/\s/g, '') };

    for (const d of ocrResult.detections) {
      const m = d.text.toUpperCase().match(plateRegex);
      if (m) return { vehicleNo: m[0].replace(/\s/g, '') };
    }

    throw new Error('No plate pattern found');
  });
};

module.exports = {
  processChallanImage,
  processPlateImage,
  runOpenAIParsing
};
