# 0.5.9 migration
Code only here. All mutable data lives in ../Workspace. Previous paths and sibling tools below are historical.

# INKFRAME: จุดเริ่มต้นของทุก agent (Claude, Codex, OpenBot)

โฟลเดอร์นี้คือ **source of truth เดียว** ของโปรแกรม รุ่นปัจจุบัน 0.5.9
`E:\INKFRAME-Studio\Dev`
อย่าย้ายหรือเปลี่ยนชื่อโฟลเดอร์ เพราะ `INKFRAME.exe` อ้าง path นี้ตรง ๆ คุยกับผู้ใช้เป็นภาษาไทย

## เป้าหมาย
โปรแกรมวาดมังงะขาวดำสำหรับ WEBTOON แนวตั้ง วาดด้วยปากกาและเจน AI บน Canvas เดียวกัน ผู้วาดคุมองค์ประกอบ เลเยอร์ และการยืนยันผลลัพธ์

## แก้ที่ไหน
| ไฟล์ | หน้าที่ |
|---|---|
| `src/index.base.html` | โปรแกรมหลัก (vanilla JS, Canvas 2D, tile 512 px) |
| `src/ui06.css`, `src/ui06.js` | หน้าตา |
| `ink058.py` | เซิร์ฟเวอร์ 127.0.0.1:18784, บันทึกงาน, ส่งงานให้ ComfyUI 18214 |
| `Launcher.cs` | ตัวเปิด EXE |
| `v058/index.html` | **ไฟล์ที่ถูกสร้าง ห้ามแก้ตรง** สร้างด้วย `src/build.py` |

## ห้ามแก้หรือลบ
- งานของผู้ใช้: `v058/project`, `history058`, `library`, `episode058.json` และ `../old-work-backup`
- ใน `E:\INKFRAME`: `.venv`, `INKFRAMEpython`, `ComfyUI`, `v045`
- `../INKFRAME058` เป็นตัวสำรองและฐานของชุดทดสอบ
- ห้ามส่งภาพหรือข้อมูลส่วนตัวออกภายนอก

## วิธีทำงานร่วมกัน
1. ให้มีผู้แก้ทีละคน ก่อนเริ่มให้อ่าน "งานตอนนี้" ด้านล่าง ถ้ามีชื่อคนอื่นอยู่ ให้ถามผู้ใช้ก่อน
2. ใส่ชื่อและไฟล์ที่จะแก้ แล้วทำทีละเรื่อง
3. ปิด INKFRAME ก่อนสร้างและทดสอบ
   ```powershell
   $py = 'E:\INKFRAME\.venv\Scripts\python.exe'
   $app = 'E:\INKFRAME-Studio\Dev'
   & $py -B "$app\src\build.py"
   & $py -B "$app\..\claude-tests-058\run.py" --source $app
   ```
   ต้องได้ `NEW PROBLEMS 0` ชุดทดสอบใช้สำเนาชั่วคราวและ GPU จำลอง
4. บอกตามจริงว่าอะไรทดสอบแล้วและอะไรยัง แล้วลบชื่อออกและเพิ่มบันทึกหนึ่งบรรทัด

## งานตอนนี้
- ผู้แก้: ว่าง

## ยังไม่เสร็จ
- ยังไม่ได้ลองกับของจริงใน 0.5.9: ปากกา, เจนภาพ, ตัดพื้นหลัง
- บั๊กที่รู้แล้ว: A2, A3, L2, L4, S3, P1, ประวัติเสีย 1 ไฟล์ทำให้รายการหาย, tile ที่โหลดพลาดไม่ลองใหม่ (รายละเอียดใน `../claude-review-058/REPORT.md`)
- V0.6 หุ่น 3D + กล้อง + อาวุธ: ร่างอยู่ใน `../claude-review-058/V06-INTERFACE.md` อย่าเริ่มเปลี่ยน engine ทั้งระบบ

## บันทึก
- 2026-12-26 Claude: รวม 0.5.8 + แก้ 5 เรื่อง + UI ใหม่ เป็น 0.5.9 เทสต์ 57 จาก 67, ปัญหาใหม่ 0
