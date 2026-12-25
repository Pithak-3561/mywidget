# mywidget

หน้าต่างเล็กบนเดสก์ท็อปที่บอกว่า Claude Code กำลังทำอะไร เสร็จหรือยัง และกำลังรอคำตอบจากคุณไหม ใช้ได้บน Windows และ macOS

- **การ์ดงาน:** ขั้นตอนที่ทำอยู่ เวลาที่ใช้ ผู้ช่วยและคำสั่งที่รันอยู่เบื้องหลัง
- **รอคุณตอบ:** คำถามท้ายคำตอบ กล่องคำถาม แผนที่รออนุมัติ และการขออนุญาต
- **ตอบใช่/ไม่ใช่ได้จาก widget:** คำถามแบบ "ให้ผม push เลยไหมครับ?" มีปุ่ม "ทำเลย" กับ "ยังไม่ต้อง"
- **ไฟล์ผลงาน:** มีปุ่มเปิดของแต่ละไฟล์
- **ล้างที่จบแล้ว:** ปุ่มเดียวเอารายการที่จบแล้วออกทั้งหมด งานที่ยังทำอยู่หรือรอคำตอบไม่หาย และไม่ลบไฟล์
- **ปลายทางของ push:** ไอคอนและที่อยู่ของ GitHub, GitLab, Bitbucket หรือเซิร์ฟเวอร์ของคุณเอง
- **อัปเดตได้จาก widget:** มีรุ่นใหม่เมื่อไร จะมีปุ่มให้กดอัปเดต
- **build, test, lint, ติดตั้ง package:** จับเองจาก terminal ไหนก็ได้เมื่อรันเกิน 3 วินาที ครั้งถัดไปมี % จากเวลาครั้งก่อน
- **เว็บที่เปิดอยู่ในเครื่อง:** ไอคอนของ dev server และ container ของ Docker ทีละพอร์ต คลิกเพื่อเปิด คลิกขวาเพื่อ Restart หรือ Close
- **สถานะเครื่อง:** CPU, RAM, การ์ดจอ, ดิสก์, เน็ต และโปรแกรมที่ใช้มากที่สุด (บน Mac ไม่มีการ์ดจอและความเร็วดิสก์)
- **Speedtest:** ปุ่มในหน้าสถานะเครื่อง วัด ping ดาวน์โหลด และอัปโหลดกับเซิร์ฟเวอร์ของ Cloudflare เฉพาะตอนที่กด ใช้เน็ตไม่เกิน 460 MB ต่อครั้ง
- **โควตา:** โควตา Claude และเครดิต Magnific ถ้าเชื่อมต่อไว้ ดูได้โดยไม่เสีย token
- **ย่อได้:** เหลือแค่ไอคอนลอย ไอคอนเว็บและ Docker ซ้อนอยู่หลังไอคอนงาน ชี้เมาส์แล้วหน้าต่างกลับมา
- **ตั้งค่า:** ปุ่มเฟืองเปิดสวิตช์ต่างๆ และรายการ MCP, ปลั๊กอิน และ Skills ของ Claude Code พร้อมโลโก้ คำอธิบาย และปุ่มถอนออก ส่วนที่มาจากบัญชี claude.ai หรือ Chrome มีปุ่มพาไปหน้าจัดการ
- **เจอของติดตั้งใหม่เอง:** ติดตั้ง MCP, ปลั๊กอิน หรือ Skill เมื่อไร ไม่ว่าสั่ง Claude หรือพิมพ์คำสั่งเอง widget จะแจ้งและใส่โลโก้ให้

## ติดตั้ง

ต้องมี [Node.js](https://nodejs.org) 22.12 ขึ้นไป และ Claude Code

```
npm install -g github:Pithak-3561/mywidget#stable
mywidget install
```

ถ้าเครื่องไม่มี git ใช้บรรทัดนี้แทนบรรทัดแรก:

```
npm install -g https://github.com/Pithak-3561/mywidget/archive/refs/heads/stable.tar.gz
```

`mywidget install` จะโหลดตัวหน้าต่าง (Electron) ในครั้งแรก ใส่ hook ใน `~/.claude/settings.json` โดยสำรองไฟล์เดิมไว้เป็น `settings.json.bak-mywidget` แล้วเปิด widget จากนั้นเปิด Claude Code ใหม่ widget จะเปิดเองทุกครั้งที่เริ่ม session

## คำสั่ง

| คำสั่ง | ทำอะไร |
|---|---|
| `mywidget start` / `stop` | เปิด / ปิด widget |
| `mywidget status` | ดูว่าติดตั้งครบไหม |
| `mywidget update` | โหลดรุ่นล่าสุดที่ผ่านเทสต์แล้ว |
| `mywidget run npm run build` | รันคำสั่งและแสดงใน widget ครั้งถัดไปมี % จากเวลาครั้งก่อน |
| `mywidget set render --title "เรนเดอร์" --done 30 --total 100` | ส่งความคืบหน้าของงานเอง |
| `mywidget set render --status done --file out.mp4` | จบงาน พร้อมปุ่มเปิดไฟล์ |
| `mywidget remove render` | เอางานออก |
| `mywidget uninstall` | เอา hook ออกและปิด widget (`--purge` ลบข้อมูลด้วย) |

เคยใช้ widget รุ่น Python บน Windows: `mywidget install --replace-old` จะเอา hook ของรุ่นนั้นออกให้

## ปุ่มตอบใช้กับ terminal ไหนได้

คำตอบจะถูกพิมพ์เข้า terminal ของ session ที่ถาม ถ้ามีข้อความพิมพ์ค้างอยู่ คำตอบจะต่อท้ายข้อความนั้น

- **Windows:** Windows Terminal, หน้าต่าง console และ terminal ใน VS Code
- **macOS:** Terminal, iTerm2 และ tmux ครั้งแรก macOS จะถามว่าให้ควบคุม terminal ได้ไหม ต้องกดอนุญาต
- **ที่อื่น** เช่น terminal ใน VS Code บน Mac: ยังส่งไม่ได้ widget จะบอกให้ตอบใน Claude

## git server ของคุณเอง

เพิ่มใน `~/.mywidget/config.json` โดย `kind` เป็น `github`, `gitlab`, `gitlab-own`, `bitbucket` หรือ `git`:

```json
{ "gitHosts": { "git.example.com": { "kind": "gitlab-own", "name": "ชื่อที่อยากให้แสดง" } } }
```

## ข้อมูลอยู่ที่ไหน

ทุกอย่างอยู่ใน `~/.mywidget` บนเครื่องของคุณ widget ไม่ส่งข้อมูลของคุณออกไปไหน ส่วนหน้าต่างโควตาถามยอดผ่าน Claude Code ที่คุณเข้าสู่ระบบไว้

โลโก้ในหน้าตั้งค่ามาจาก [Simple Icons](https://simpleicons.org) ที่ติดมากับโปรแกรม หรือไฟล์ไอคอนในปลั๊กอินและ Skill เอง ถ้าไม่มี widget จะโหลดไอคอนจากเว็บของบริการนั้นโดยตรง (เช่น MCP ที่ `mcp.example.com` โหลดจาก `example.com`) ปิดได้ในหน้าตั้งค่า เครื่องหมายการค้าเป็นของเจ้าของแต่ละราย

widget อ่านรายชื่อโปรแกรมที่รันอยู่เพื่อจับคำสั่งและ dev server ปิดได้โดยใส่ `"watch": false` ใน `~/.mywidget/config.json`

## อัปเดต

widget อ่านเลขรุ่นจาก `package.json` ใน branch `stable` บน GitHub ตอนเปิดและทุก 1 ชั่วโมง ถ้ามีรุ่นใหม่จะมีปุ่ม "มีรุ่นใหม่" กดแล้ว widget จะปิด อัปเดต และเปิดใหม่เอง ถ้าไม่สำเร็จ ดูสาเหตุได้ที่ `~/.mywidget/update.log`

ปิดการตรวจได้โดยใส่ `"checkUpdate": false` ใน `~/.mywidget/config.json`

**ออกรุ่นใหม่:** รัน `npm version minor` (หรือ `patch`) แล้ว push ขึ้น `main` เมื่อเทสต์บน Windows ผ่าน GitHub จะเลื่อน `stable` มาที่ commit นั้นเอง ถ้าไม่ผ่าน ผู้ใช้จะไม่ได้รับรุ่นนั้น (ผล Mac ยังไม่นำมาตัดสิน) ถ้าไม่เปลี่ยนเลขรุ่น widget จะไม่แจ้ง

## พัฒนาต่อ

```
npm ci
npm test
node test/shots.js     # ถ่ายภาพหน้าต่างด้วยข้อมูลตัวอย่าง ลงใน shots/
npm start
```
