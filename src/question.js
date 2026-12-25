'use strict';
const short = (s, n) => { s = String(s).split(/\s+/).filter(Boolean).join(' '); return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…'; };

const ASKS = /\?(?=[\s*_)"”’\]]|$)|ไหม(?=ครับ|คะ|ค่ะ|[\s*_]|$)|ไหนดี|หรือเปล่า|(^|\s)(เลือก\s*\S+\s*หรือ|(รบกวน|ช่วย)(บอก|ส่ง|เลือก|ยืนยัน|ระบุ)|ขอทราบ|ขอถาม)/;
const LIST = /^([-*•|]\s|\|\S|\d+[.)]\s)/;

// the line that asks the user something at the end of an answer; the choices may be listed under it
function question(msg) {
  let left = 2;
  for (const line of String(msg || '').replace(/```[\s\S]*?(```|$)/g, '').split(/\r?\n/).reverse()) {
    const full = line.trim();
    if (!full) continue;
    const l = full.replace(/`[^`\n]*`|https?:\/\/\S+/g, '').trim(); // a ? inside code or a link asks nothing
    if (ASKS.test(l)) return full.replace(/^([-*•]|\d+[.)])\s+|\*\*|`/g, '');
    if (!LIST.test(l) && --left === 0) break;
  }
  return '';
}

// an offer to go ahead that a plain yes or no answers; anything with a choice in it is left to the terminal
const yesno = q => /(ให้ผม|ให้ฉัน|ให้ดิฉัน|ต้องการให้|จะให้).*ไหม|เลยไหม|^(Want me to|Should I|Shall I|Do you want me to|Would you like me to)\b/.test(q)
  && !/ไหน|อะไร|เท่าไ|กี่|ใคร|เมื่อไ|อย่างไร|ยังไง|หรือ(?!ยัง|เปล่า)|\bor\b|\b(which|what)\b/i.test(q);

// the reply typed into the terminal, and how the hook knows it again
const REPLY = { yes: 'ใช่ ทำได้เลย', no: 'ยังไม่ต้องทำ' };
const reply = (say, q) => `${REPLY[say]} (ตอบคำถาม: ${String(q).replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ')})`;
const isReply = p => /^(ใช่ ทำได้เลย|ยังไม่ต้องทำ) \(ตอบคำถาม: /.test(p);

module.exports = { short, question, yesno, reply, isReply, REPLY };
