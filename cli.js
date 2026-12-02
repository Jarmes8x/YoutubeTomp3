const { getVideoInfo, downloadMp3, DEFAULT_DOWNLOAD_DIR } = require('./downloader');

async function main() {
  const args = process.argv.slice(2);
  const url = args[0];
  const quality = args[1] || '192';

  if (!url) {
    console.log('วิธีใช้งาน: node cli.js <YouTube_URL> [quality: 128|192|320]');
    console.log('ตัวอย่าง:  node cli.js "https://www.youtube.com/watch?v=dQw4w9WgXcQ" 320');
    process.exit(1);
  }

  try {
    console.log('กำลังดึงข้อมูลวิดีโอ...');
    const info = await getVideoInfo(url);
    console.log(`เพลง: ${info.title}`);
    console.log(`ช่อง: ${info.uploader} | ความยาว: ${info.durationString}`);
    console.log(`คุณภาพ MP3: ${quality} kbps`);
    console.log(`โฟลเดอร์ปลายทาง: ${DEFAULT_DOWNLOAD_DIR}\n`);

    const result = await downloadMp3({
      url,
      quality,
      onProgress: (p) => {
        if (p.stage === 'downloading') {
          process.stdout.write(`\rกำลังดาวน์โหลด: ${p.percent.toFixed(1)}% ${p.speed ? `(${p.speed})` : ''}   `);
        } else if (p.stage === 'converting') {
          process.stdout.write('\rกำลังแปลงไฟล์เป็น MP3...                              \n');
        }
      },
    });

    console.log(`\nเสร็จสมบูรณ์! บันทึกไฟล์ที่: ${result.filePath}`);
  } catch (err) {
    console.error('\nเกิดข้อผิดพลาด:', err.message);
    process.exit(1);
  }
}

main();
