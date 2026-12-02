# YouTube to MP3 Downloader

โปรแกรมสำหรับดาวน์โหลดเสียงจากลิงก์ YouTube และแปลงเป็นไฟล์ `.mp3` คุณภาพสูง (128 / 192 / 320 kbps) พร้อมฝังข้อมูลเพลง (Metadata) และรูปปก (Thumbnail) อัตโนมัติ รองรับทั้งการใช้งานผ่าน **หน้าเว็บ (Web UI)** และ **เทอร์มินัล (CLI)**

---

## ฟีเจอร์หลัก

- **Web UI** — วางลิงก์ YouTube, ตรวจสอบข้อมูลวิดีโอ (ชื่อเพลง, ช่อง, ความยาว, รูปปก), เลือกคุณภาพเสียง และติดตามความคืบหน้าแบบเรียลไทม์ (Server-Sent Events)
- **CLI** — สั่งดาวน์โหลดและแปลงไฟล์ MP3 ได้ทันทีจาก Command Line
- **ไม่ต้องติดตั้ง FFmpeg หรือ yt-dlp เอง** — ใช้ `ffmpeg-static` ที่มากับแพ็กเกจ และดาวน์โหลด `yt-dlp` อัตโนมัติเมื่อใช้งานครั้งแรก
- **ฝัง Metadata และปกอัลบั้ม** — บันทึกชื่อเพลง ศิลปิน และรูปปกวิดีโอลงในไฟล์ MP3 อัตโนมัติ
- **จัดการไฟล์ในตัว** — ดูรายการไฟล์ที่ดาวน์โหลดแล้ว ดาวน์โหลดซ้ำผ่านเบราว์เซอร์ หรือลบไฟล์ได้จากหน้าเว็บ

---

## หลักการทำงาน (Architecture & Workflow)

```mermaid
flowchart LR
    U["ผู้ใช้ (Web UI / CLI)"] -->|"1. ส่งลิงก์ YouTube + คุณภาพ MP3"| S["server.js / cli.js"]
    S -->|"2. เรียกใช้ฟังก์ชัน"| D["downloader.js"]
    D -->|"3. ตรวจสอบและเตรียมไบนารี"| B["yt-dlp + Node.js runtime"]
    B -->|"4. ดึงข้อมูล / สตรีมเสียง"| YT["YouTube"]
    B -->|"5. แปลงไฟล์ + ฝังปก & Metadata"| FF["ffmpeg-static"]
    FF -->|"6. บันทึกไฟล์ .mp3"| OUT["downloads/"]
    S -->|"7. ส่งสถานะความคืบหน้า (SSE)"| U
```

1. **ตรวจสอบลิงก์และเตรียมเครื่องมือ (`downloader.js`)**
   - ตรวจสอบรูปแบบ URL ว่าเป็นโดเมนของ YouTube (`youtube.com`, `youtu.be`, `music.youtube.com`)
   - ตรวจสอบว่ามีไฟล์ `bin/yt-dlp.exe` หรือยัง หากไม่มี `yt-dlp-wrap` จะดาวน์โหลดจาก GitHub Releases ให้อัตโนมัติ
2. **ดึงข้อมูลวิดีโอ (`getVideoInfo`)**
   - เรียก `yt-dlp` ด้วย `--dump-single-json --skip-download` ร่วมกับ `--js-runtimes node:<path>` เพื่อถอดรหัสข้อมูลวิดีโอจาก YouTube โดยไม่ต้องโหลดไฟล์วิดีโอก่อน
3. **ดาวน์โหลดและแปลงเป็น MP3 (`downloadMp3`)**
   - ใช้ `yt-dlp` ดึงสตรีมเสียงที่ดีที่สุด (`-x --audio-format mp3`) ตามบิตเรตที่เลือก (`128K`, `192K`, `320K`)
   - ส่งต่อให้ `ffmpeg-static` แปลงไฟล์เป็น `.mp3` พร้อมฝัง Metadata (`--add-metadata`) และรูปปก (`--embed-thumbnail`)
   - ใช้ `--windows-filenames` เพื่อให้ชื่อไฟล์ปลอดภัยกับระบบไฟล์ Windows และบันทึกไว้ในโฟลเดอร์ `downloads/`
4. **แสดงผลแบบเรียลไทม์ (`server.js` + `public/index.html`)**
   - หน้าเว็บเชื่อมต่อกับ `GET /api/download` ผ่าน **Server-Sent Events (SSE)** เพื่อรับเปอร์เซ็นต์การดาวน์โหลด ความเร็ว และสถานะการแปลงไฟล์แบบทันที

---

## ความต้องการของระบบ (Prerequisites)

- **Node.js** เวอร์ชัน 18 ขึ้นไป (ทดสอบแล้วบน Node.js v22)
- การเชื่อมต่ออินเทอร์เน็ต (สำหรับดึงข้อมูลจาก YouTube และดาวน์โหลด `yt-dlp` ในครั้งแรก)

---

## การติดตั้ง (Installation)

```bash
git clone <YOUR_REPOSITORY_URL>
cd youtube-mp3-downloader
npm install
```

---

## วิธีใช้งาน (Usage)

### 1. ใช้งานผ่านหน้าเว็บ (Web UI)

```bash
npm start
```

จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

### 2. ใช้งานผ่านเทอร์มินัล (CLI)

```bash
node cli.js "<YouTube_URL>" [quality: 128|192|320]
```

ตัวอย่าง:

```bash
node cli.js "https://www.youtube.com/watch?v=jNQXAC9IVRw" 192
```

ไฟล์ MP3 ที่ดาวน์โหลดเสร็จแล้วจะถูกบันทึกไว้ในโฟลเดอร์ `downloads/`

---

## โครงสร้างโปรเจกต์

```text
youtube-mp3-downloader/
├── public/
│   └── index.html        # หน้าเว็บ UI (HTML/CSS/JS + SSE)
├── downloader.js         # Core logic สำหรับ yt-dlp และ ffmpeg
├── server.js             # Express server และ REST/SSE API
├── cli.js                # Command-line interface
├── package.json          # ข้อมูลโปรเจกต์และ dependencies
├── .gitignore            # ไฟล์และโฟลเดอร์ที่ไม่ต้องอัปโหลดขึ้น Git
└── README.md             # เอกสารแนะนำโปรเจกต์
```

---

## API Endpoints

| Method | Endpoint | คำอธิบาย |
| :--- | :--- | :--- |
| `POST` | `/api/info` | ดึงข้อมูลวิดีโอจากลิงก์ YouTube (`{ "url": "..." }`) |
| `GET` | `/api/download` | ดาวน์โหลดและแปลงเป็น MP3 พร้อมส่งสถานะแบบ SSE (`?url=...&quality=192`) |
| `GET` | `/api/files` | แสดงรายการไฟล์ `.mp3` ทั้งหมดในโฟลเดอร์ `downloads/` |
| `GET` | `/api/files/:name` | ดาวน์โหลดไฟล์ `.mp3` ตามชื่อไฟล์ |
| `DELETE` | `/api/files/:name` | ลบไฟล์ `.mp3` ออกจากโฟลเดอร์ `downloads/` |

---

## หมายเหตุ

โปรเจกต์นี้จัดทำขึ้นเพื่อการศึกษาและการใช้งานส่วนตัว กรุณาเคารพลิขสิทธิ์ของเนื้อหาและเงื่อนไขการใช้งานของ YouTube
