const express = require('express');
const fs = require('fs');
const path = require('path');
const {
  DEFAULT_DOWNLOAD_DIR,
  isValidYouTubeUrl,
  ensureYtDlp,
  getVideoInfo,
  downloadMp3,
} = require('./downloader');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

if (!fs.existsSync(DEFAULT_DOWNLOAD_DIR)) {
  fs.mkdirSync(DEFAULT_DOWNLOAD_DIR, { recursive: true });
}

app.post('/api/info', async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!isValidYouTubeUrl(url)) {
      return res.status(400).json({ error: 'กรุณาใส่ลิงก์ YouTube ที่ถูกต้อง' });
    }
    const info = await getVideoInfo(url);
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message || 'ไม่สามารถดึงข้อมูลวิดีโอได้' });
  }
});

app.get('/api/download', async (req, res) => {
  const { url, quality = '192' } = req.query;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  if (!isValidYouTubeUrl(url)) {
    sendEvent('error', { message: 'กรุณาใส่ลิงก์ YouTube ที่ถูกต้อง' });
    return res.end();
  }

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  try {
    sendEvent('status', { message: 'กำลังเตรียม yt-dlp และเริ่มดาวน์โหลด...' });
    await ensureYtDlp();

    const result = await downloadMp3({
      url,
      quality,
      outputDir: DEFAULT_DOWNLOAD_DIR,
      onProgress: (progress) => {
        if (!closed) {
          sendEvent('progress', progress);
        }
      },
    });

    if (!closed) {
      const fileName = result.fileName || path.basename(result.filePath);
      sendEvent('done', {
        fileName,
        filePath: result.filePath,
        downloadUrl: `/api/files/${encodeURIComponent(fileName)}`,
      });
      res.end();
    }
  } catch (err) {
    if (!closed) {
      sendEvent('error', { message: err.message || 'เกิดข้อผิดพลาดในการดาวน์โหลด' });
      res.end();
    }
  }
});

app.get('/api/files', (req, res) => {
  try {
    if (!fs.existsSync(DEFAULT_DOWNLOAD_DIR)) {
      return res.json({ files: [], downloadDir: DEFAULT_DOWNLOAD_DIR });
    }
    const entries = fs
      .readdirSync(DEFAULT_DOWNLOAD_DIR)
      .filter((name) => name.toLowerCase().endsWith('.mp3'))
      .map((name) => {
        const fullPath = path.join(DEFAULT_DOWNLOAD_DIR, name);
        const stat = fs.statSync(fullPath);
        return {
          name,
          size: stat.size,
          mtime: stat.mtimeMs,
          downloadUrl: `/api/files/${encodeURIComponent(name)}`,
        };
      })
      .sort((a, b) => b.mtime - a.mtime);

    res.json({ files: entries, downloadDir: DEFAULT_DOWNLOAD_DIR });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/files/:name', (req, res) => {
  const safeName = path.basename(req.params.name);
  const targetPath = path.join(DEFAULT_DOWNLOAD_DIR, safeName);
  if (!fs.existsSync(targetPath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์' });
  }
  res.download(targetPath, safeName);
});

app.delete('/api/files/:name', (req, res) => {
  const safeName = path.basename(req.params.name);
  const targetPath = path.join(DEFAULT_DOWNLOAD_DIR, safeName);
  if (!fs.existsSync(targetPath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์' });
  }
  fs.unlinkSync(targetPath);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`YouTube MP3 Downloader กำลังทำงานที่ http://localhost:${PORT}`);
  console.log(`โฟลเดอร์เก็บไฟล์ MP3: ${DEFAULT_DOWNLOAD_DIR}`);
});
