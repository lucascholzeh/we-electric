import { createHash } from 'node:crypto';

// Generates small test documents; never reads or interprets an acquired PDF.
export function syntheticPdf({ pages = 1, encryptedPassword, rotate = 0, userUnit = 1, activeContent = false } = {}) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  add(`<< /Type /Catalog /Pages 2 0 R${activeContent ? ' /OpenAction << /S /JavaScript /JS (throw new Error\\(\\"PDF_SCRIPT_RAN\\"\\)) >>' : ''} >>`);
  add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const content = 'BT /F1 12 Tf 1 0 0 1 40 250 Tm (zero 0 / km/le) Tj 0 -24 Td (different line) Tj ET';
  const stream = add(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
  const kids = [];
  for (let index = 0; index < pages; index += 1) kids.push(`${add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /CropBox [10 20 290 380] /Rotate ${rotate} /UserUnit ${userUnit} /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${stream} 0 R >>`)} 0 R`);
  objects[1] = `<< /Type /Pages /Count ${pages} /Kids [${kids.join(' ')}] >>`;
  let encryption = '';
  if (encryptedPassword !== undefined) {
    const padding = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
    const padded = (password) => Buffer.concat([Buffer.from(password, 'ascii'), padding]).subarray(0, 32);
    const md5 = (bytes) => createHash('md5').update(bytes).digest();
    const rc4 = (key, bytes) => {
      const state = Array.from({ length: 256 }, (_, index) => index);
      let j = 0;
      for (let i = 0; i < 256; i += 1) { j = (j + state[i] + key[i % key.length]) % 256; [state[i], state[j]] = [state[j], state[i]]; }
      let i = 0; j = 0;
      return Buffer.from([...bytes].map((byte) => { i = (i + 1) % 256; j = (j + state[i]) % 256; [state[i], state[j]] = [state[j], state[i]]; return byte ^ state[(state[i] + state[j]) % 256]; }));
    };
    const id = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
    const owner = rc4(md5(padded('fixture-owner')).subarray(0, 5), padded(encryptedPassword));
    const permissions = Buffer.alloc(4); permissions.writeInt32LE(-4);
    const key = md5(Buffer.concat([padded(encryptedPassword), owner, permissions, id])).subarray(0, 5);
    const user = rc4(key, padding);
    const index = add(`<< /Filter /Standard /V 1 /R 2 /Length 40 /O <${owner.toString('hex')}> /U <${user.toString('hex')}> /P -4 >>`);
    encryption = ` /Encrypt ${index} 0 R /ID [<${id.toString('hex')}> <${id.toString('hex')}>]`;
  }
  let document = '%PDF-1.7\n';
  const offsets = [0];
  objects.forEach((body, index) => { offsets.push(Buffer.byteLength(document)); document += `${index + 1} 0 obj\n${body}\nendobj\n`; });
  const start = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${encryption} >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(document);
}
