const fs = require('fs');
const path = require('path');
const YTDlpWrap = require('yt-dlp-wrap').default;
const ffmpegPath = require('ffmpeg-static');

const BIN_DIR = path.join(__dirname, 'bin');
const YT_DLP_PATH = path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
const DEFAULT_DOWNLOAD_DIR = path.join(__dirname, 'downloads');

const ALLOWED_QUALITIES = new Set(['128', '192', '320']);

function isValidYouTubeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtu.be'
    );
  } catch {
    return false;
  }
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

async function ensureYtDlp() {
  if (!fs.existsSync(BIN_DIR)) {
    fs.mkdirSync(BIN_DIR, { recursive: true });
  }
  if (!fs.existsSync(YT_DLP_PATH)) {
    await YTDlpWrap.downloadFromGithub(YT_DLP_PATH);
  }
  return new YTDlpWrap(YT_DLP_PATH);
}

async function getVideoInfo(url) {
  if (!isValidYouTubeUrl(url)) {
    throw new Error('ลิงก์ YouTube ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
  }
  const ytDlp = await ensureYtDlp();
  const stdout = await ytDlp.execPromise([
    url.trim(),
    '--no-playlist',
    '--dump-single-json',
    '--skip-download',
    '--no-warnings',
    '--js-runtimes',
    `node:${process.execPath}`,
  ]);
  const info = JSON.parse(stdout);
  return {
    id: info.id,
    title: info.title || 'Unknown Title',
    uploader: info.uploader || info.channel || 'Unknown',
    duration: info.duration || 0,
    durationString: info.duration_string || formatDuration(info.duration),
    thumbnail: info.thumbnail || '',
    webpageUrl: info.webpage_url || url.trim(),
  };
}

async function downloadMp3({ url, quality = '192', outputDir = DEFAULT_DOWNLOAD_DIR, onProgress }) {
  if (!isValidYouTubeUrl(url)) {
    throw new Error('ลิงก์ YouTube ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
  }
  const cleanQuality = ALLOWED_QUALITIES.has(String(quality)) ? String(quality) : '192';

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const ytDlp = await ensureYtDlp();
  const outputTemplate = path.join(outputDir, '%(title)s.%(ext)s');

  const args = [
    url.trim(),
    '--no-playlist',
    '--js-runtimes',
    `node:${process.execPath}`,
    '-x',
    '--audio-format',
    'mp3',
    '--audio-quality',
    `${cleanQuality}K`,
    '--ffmpeg-location',
    ffmpegPath,
    '--windows-filenames',
    '--add-metadata',
    '--embed-thumbnail',
    '--newline',
    '--print',
    'after_move:FINAL_MP3_PATH:%(filepath)s',
    '-o',
    outputTemplate,
  ];

  return new Promise((resolve, reject) => {
    let finalFilePath = '';
    let stderrOutput = '';
    const emitter = ytDlp.exec(args);

    if (emitter.ytDlpProcess && emitter.ytDlpProcess.stdout) {
      emitter.ytDlpProcess.stdout.on('data', (chunk) => {
        const lines = chunk.toString('utf8').split(/\r?\n/);
        for (const line of lines) {
          if (line.startsWith('FINAL_MP3_PATH:')) {
            finalFilePath = line.replace('FINAL_MP3_PATH:', '').trim();
          }
        }
      });
    }

    if (emitter.ytDlpProcess && emitter.ytDlpProcess.stderr) {
      emitter.ytDlpProcess.stderr.on('data', (chunk) => {
        stderrOutput += chunk.toString('utf8');
      });
    }

    emitter.on('progress', (progress) => {
      if (typeof onProgress === 'function') {
        onProgress({
          stage: 'downloading',
          percent: progress.percent || 0,
          speed: progress.currentSpeed || '',
          eta: progress.eta || '',
        });
      }
    });

    emitter.on('ytDlpEvent', (eventType, eventData) => {
      if (eventType === 'ExtractAudio' && typeof onProgress === 'function') {
        onProgress({
          stage: 'converting',
          percent: 100,
          speed: '',
          eta: '',
          detail: eventData,
        });
      }
    });

    emitter.on('error', (err) => {
      reject(new Error(err.message || stderrOutput || 'ดาวน์โหลดไม่สำเร็จ'));
    });

    emitter.on('close', (code) => {
      if (code === 0) {
        resolve({
          filePath: finalFilePath,
          fileName: finalFilePath ? path.basename(finalFilePath) : '',
          outputDir,
        });
      } else {
        reject(new Error(stderrOutput.trim() || `yt-dlp exited with code ${code}`));
      }
    });
  });
}

module.exports = {
  DEFAULT_DOWNLOAD_DIR,
  isValidYouTubeUrl,
  ensureYtDlp,
  getVideoInfo,
  downloadMp3,
};
