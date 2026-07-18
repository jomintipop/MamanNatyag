const express = require('express');
const app = express();
// Жестко привязываем порт 8080 (этого требует Koyeb по умолчанию)
const PORT = process.env.PORT || 8080; 

let recordedChunks = [];
let isRecordingActive = false;
let currentEspCommand = "IDLE";
let lastEspHeartbeat = 0;

app.use(express.raw({ type: 'application/octet-stream', limit: '50mb' }));

app.get('/', (req, res) => {
  res.send(`
  <!DOCTYPE html>
  <html lang="ru">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>HQ Аудионяня на Koyeb</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: 'Segoe UI', sans-serif; background: #0f172a; color: #f8fafc;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        min-height: 100vh; padding: 20px;
      }
      .card {
        background: #1e293b; padding: 30px; border-radius: 16px;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3); text-align: center;
        width: 100%; max-width: 400px; border: 1px solid #334155;
      }
      h1 { font-size: 24px; margin-bottom: 8px; color: #38bdf8; }
      .subtitle { font-size: 14px; color: #94a3b8; margin-bottom: 24px; }
      .status-container { display: flex; justify-content: center; gap: 8px; margin-bottom: 20px; }
      .status { font-size: 12px; font-weight: 600; padding: 6px 12px; border-radius: 20px; background: #334155; color: #cbd5e1; }
      .status.recording { background: #dc2626; color: white; animation: pulse 1.5s infinite; }
      .status.online { background: #16a34a; color: white; }
      .status.offline { background: #b91c1c; color: white; }
      .config-box { background: #0f172a; padding: 15px; border-radius: 8px; margin-bottom: 20px; border: 1px solid #475569; }
      .config-box label { font-size: 13px; color: #94a3b8; display: block; margin-bottom: 6px; text-align: left; }
      .config-row { display: flex; gap: 10px; }
      .config-box input { flex: 1; background: #1e293b; border: 1px solid #475569; padding: 8px; border-radius: 6px; color: white; font-size: 16px; text-align: center; }
      .config-box select { background: #1e293b; border: 1px solid #475569; padding: 8px; border-radius: 6px; color: white; }
      .btn { width: 100%; background: #0284c7; border: none; color: white; padding: 14px; font-size: 16px; font-weight: 600; cursor: pointer; border-radius: 8px; }
      .btn:hover { background: #0369a1; }
      .btn:disabled { background: #475569; color: #94a3b8; cursor: not-allowed; }
      .player-container { margin-top: 25px; display: none; background: #0f172a; padding: 15px; border-radius: 8px; }
      audio { width: 100%; margin-top: 10px; }
      @keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.6; } 100% { opacity: 1; } }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>HQ Диктофон Koyeb</h1>
      <div class="subtitle">Запись без пауз (16 кГц)</div>
      
      <div class="status-container">
        <div class="status" id="espStatus">📡 Проверка связи...</div>
        <div class="status" id="status">Статус: Готов</div>
      </div>

      <div class="config-box" id="configBox">
        <label>Сколько минут/секунд записать:</label>
        <div class="config-row">
          <input type="number" id="timeValue" value="30" min="1">
          <select id="timeUnit">
            <option value="1">Секунд</option>
            <option value="60">Минут</option>
          </select>
        </div>
      </div>

      <button class="btn" id="startBtn" disabled>🛑 Запустить запись</button>

      <div class="player-container" id="playerContainer">
        <p style="font-size: 13px; color: #38bdf8;">🎙️ Результат записи:</p>
        <audio id="audioPlayer" controls></audio>
      </div>
    </div>

    <script>
      const startBtn = document.getElementById('startBtn');
      const statusDiv = document.getElementById('status');
      const espStatusDiv = document.getElementById('espStatus');
      const configBox = document.getElementById('configBox');
      const timeValueInput = document.getElementById('timeValue');
      const timeUnitSelect = document.getElementById('timeUnit');
      const playerContainer = document.getElementById('playerContainer');
      const audioPlayer = document.getElementById('audioPlayer');

      let checkInterval;
      let isRecordingActive = false;

      async function updateSystemStatus() {
        try {
          const res = await fetch('/check-status');
          const data = await res.json();
          
          if (data.online) {
            espStatusDiv.innerText = "🟢 МИКРОФОН В СЕТИ";
            espStatusDiv.className = "status online";
            if (!isRecordingActive) startBtn.disabled = false;
          } else {
            espStatusDiv.innerText = "🔴 МИКРОФОН ОТКЛЮЧЕН";
            espStatusDiv.className = "status offline";
            startBtn.disabled = true;
          }
        } catch(e) {}
      }

      setInterval(updateSystemStatus, 2000);

      startBtn.onclick = async () => {
        const val = parseInt(timeValueInput.value) || 10;
        const unit = parseInt(timeUnitSelect.value);
        const totalSeconds = val * unit;

        isRecordingActive = true;
        startBtn.disabled = true;
        configBox.style.display = "none";
        playerContainer.style.display = "none";

        await fetch('/set-config?duration=' + totalSeconds);
        
        statusDiv.innerText = "🔴 ИДЕТ ЗАПИСЬ...";
        statusDiv.className = "status recording";

        checkInterval = setInterval(async () => {
          const res = await fetch('/check-status');
          const data = await res.json();
          
          if (data.status === "DONE") {
            clearInterval(checkInterval);
            isRecordingActive = false;
            statusDiv.innerText = "🟢 ЗАПИСЬ ГОТОВА!";
            statusDiv.className = "status";
            startBtn.disabled = false;
            configBox.style.display = "block";
            
            audioPlayer.src = '/get-wav?' + Date.now();
            playerContainer.style.display = "block";
          }
        }, 1500);
      };
    </script>
  </body>
  </html>
  `);
});

app.get('/set-config', (req, res) => {
  recordedChunks = []; 
  isRecordingActive = true;
  currentEspCommand = "RECORD_" + (parseInt(req.query.duration) || 10);
  res.sendStatus(200);
});

app.get('/check-status', (req, res) => {
  const isOnline = (Date.now() - lastEspHeartbeat) < 7000;
  res.json({ status: isRecordingActive ? "RECORDING" : "DONE", online: isOnline });
});

app.get('/get-command', (req, res) => {
  lastEspHeartbeat = Date.now();
  res.send(currentEspCommand);
  if (currentEspCommand.startsWith("RECORD_")) currentEspCommand = "IDLE"; 
});

app.post('/send-audio', (req, res) => {
  lastEspHeartbeat = Date.now();
  if (req.body && req.body.length > 0) {
    recordedChunks.push(req.body);
    res.sendStatus(200);
  } else {
    res.sendStatus(400);
  }
});

app.get('/recording-finished', (req, res) => {
  lastEspHeartbeat = Date.now();
  isRecordingActive = false;
  res.sendStatus(200);
});

app.get('/get-wav', (req, res) => {
  if (recordedChunks.length === 0) return res.sendStatus(404);
  let rawBuffer = Buffer.concat(recordedChunks);
  let wavHeader = Buffer.alloc(44);
  let totalDataLen = rawBuffer.length;
  let sampleRate = 16000;

  wavHeader.write('RIFF', 0);
  wavHeader.writeUInt32LE(totalDataLen + 36, 4);
  wavHeader.write('WAVE', 8);
  wavHeader.write('fmt ', 12);
  wavHeader.writeUInt32LE(16, 16);
  wavHeader.writeUInt16LE(1, 20);
  wavHeader.writeUInt16LE(1, 22);
  wavHeader.writeUInt32LE(sampleRate, 24);
  wavHeader.writeUInt32LE(sampleRate * 2, 28);
  wavHeader.writeUInt16LE(2, 32);
  wavHeader.writeUInt16LE(16, 34);
  wavHeader.write('data', 36);
  wavHeader.writeUInt32LE(totalDataLen, 40);

  res.set('Content-Type', 'audio/wav');
  res.send(Buffer.concat([wavHeader, rawBuffer]));
});

app.listen(PORT, () => console.log(`Сервер Koyeb запущен на порту ${PORT}`));
