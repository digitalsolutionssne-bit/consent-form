// Generates a richly formatted, non-technical-friendly .xlsx People Import Template
// with styled headers, native Excel header notes/comments (comments1.xml + vmlDrawing1.vml),
// Text (@) phone columns, dropdown role hints, frozen headers, sample rows, and a Quick Guide tab.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_PATH = path.join(__dirname, '..', 'frontend', 'assets', 'ConsentForm_People_Template.xlsx');

function xmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(idx) {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

// CRC32 for standard ZIP archive generation
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf, { level: 9 });
    const crc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

const COLUMNS = [
  {
    header: 'Student Name *',
    width: 24,
    isPhone: false,
    note: "REQUIRED.\nEnter the student's full name.\nExample: Alex Tan"
  },
  {
    header: 'Class *',
    width: 13,
    isPhone: false,
    note: "REQUIRED.\nEnter the student's class name.\nExamples: 4B, 2A, 1E"
  },
  {
    header: 'Level',
    width: 13,
    isPhone: false,
    note: "OPTIONAL.\nEnter the student's level or grade.\nExamples: P4, P2, Sec 1, K2.\nIf left blank, the app automatically derives it from Class."
  },
  {
    header: 'Groups',
    width: 28,
    isPhone: false,
    note: "OPTIONAL.\nEnter one or more CCA / group names separated by commas.\nExample: Science Club CCA, Outing Team A\nNew groups are created automatically during import."
  },
  {
    header: 'Caregiver 1 Name *',
    width: 22,
    isPhone: false,
    note: "RECOMMENDED.\nFull name of the main parent or guardian.\nExample: Mrs. Tan"
  },
  {
    header: 'Caregiver 1 WhatsApp *',
    width: 22,
    isPhone: true,
    note: "RECOMMENDED (pre-formatted as Text).\nEnter WhatsApp mobile number with country code (+65) or 8-digit SG number.\nExamples: +6591234567 or 91234567\nTip: Use the exact same number for siblings to link them automatically!"
  },
  {
    header: 'Caregiver 1 Role',
    width: 16,
    isPhone: false,
    note: "OPTIONAL.\nRelationship to student.\nExamples: Mother, Father, Guardian, Grandparent.\nDefaults to Parent/Guardian if left blank."
  },
  {
    header: 'Caregiver 2 Name',
    width: 20,
    isPhone: false,
    note: "OPTIONAL.\nSecond parent or guardian's name (if applicable).\nLeave blank if the student only has 1 caregiver."
  },
  {
    header: 'Caregiver 2 WhatsApp',
    width: 20,
    isPhone: true,
    note: "OPTIONAL (pre-formatted as Text).\nSecond caregiver's WhatsApp mobile number.\nExample: +6598765432"
  },
  {
    header: 'Caregiver 2 Role',
    width: 16,
    isPhone: false,
    note: "OPTIONAL.\nSecond caregiver's relationship.\nExamples: Father, Mother, Guardian."
  },
  {
    header: 'Caregiver 3 Name',
    width: 20,
    isPhone: false,
    note: "OPTIONAL.\nThird caregiver's name (e.g., grandparent or helper).\nNeed 4 or more caregivers? Just add columns: Caregiver 4 Name, Caregiver 4 WhatsApp, Caregiver 4 Role."
  },
  {
    header: 'Caregiver 3 WhatsApp',
    width: 20,
    isPhone: true,
    note: "OPTIONAL (pre-formatted as Text).\nThird caregiver's WhatsApp mobile number.\nExample: +6591112222"
  },
  {
    header: 'Caregiver 3 Role',
    width: 16,
    isPhone: false,
    note: "OPTIONAL.\nThird caregiver's relationship.\nExamples: Grandparent, Guardian, Helper."
  }
];

const SAMPLE_ROWS = [
  ['Alex Tan (Sample)', '4B', 'P4', 'Science Club CCA, Outing Team A', 'Mrs. Tan', '+6591234567', 'Mother', 'Mr. Tan', '+6598765432', 'Father', '', '', ''],
  ['Maya Tan (Sample)', '2A', 'P2', 'Art Club', 'Mrs. Tan', '+6591234567', 'Mother', '', '', '', '', '', '']
];

const GUIDE_ROWS = [
  ['Consent Form Platform — Quick Guide for Importing People', ''],
  ['Step', 'What to Do'],
  ['1. Open the "People Import" tab', 'Start entering your students from Row 4 onwards (one student per row). You can overwrite or delete the two grey "(Sample)" rows.'],
  ['2. Check column tips anytime', 'Hover your mouse over any dark-green column header with a red corner triangle to read helpful notes for that column.'],
  ['3. Required vs Optional fields', 'Only "Student Name *" and "Class *" are strictly required. Adding Caregiver 1 Name & WhatsApp lets you send forms right away.'],
  ['4. WhatsApp phone number format', 'Phone columns are pre-formatted as Text so the "+" sign is preserved. Enter "+6591234567" or simply "91234567" (Singapore +65 is added automatically).'],
  ['5. Linking siblings automatically', 'If two students share the same parent, enter the exact same WhatsApp number for both rows — the platform automatically links siblings to that parent.'],
  ['6. Adding 3 or more caregivers', 'Columns for Caregiver 1, 2, and 3 are built in. Need more? Add "Caregiver 4 Name", "Caregiver 4 WhatsApp", "Caregiver 4 Role" to the right — or add them anytime inside the app.'],
  ['7. Auto-creating Groups / CCAs', 'In the "Groups" column, list one or more group names separated by commas (e.g., "Science Club CCA, Outing Team A"). Missing groups are created automatically.'],
  ['8. Safe to re-upload', 'If you upload a student whose exact Name and Class already exist, their caregivers and groups are updated cleanly without creating duplicate students.'],
  ['9. Save & Upload back to app', 'Save the Excel file (.xlsx), return to the People page, click "Excel Import" → "Upload Filled Excel", check the preview, and click Import!']
];

// Styles index map:
// 0: default
// 1: Title Banner (white 14pt bold, dark emerald #065F46 fill, left-middle)
// 2: Sub-banner Tip (dark teal #064E3B 10pt italic, soft mint #ECFDF5 fill, wrap, border bottom)
// 3: Required Column Header (white 11pt bold, emerald #047857 fill, centered, wrap, thin border)
// 4: Optional Column Header (white 11pt bold, slate #1E293B fill, centered, wrap, thin border)
// 5: Sample Row Normal (muted slate #64748B 10pt italic, light grey #F1F5F9 fill, thin border)
// 6: Sample Row Text/@ Phone (same as 5, numFmtId=49 '@')
// 7: Input Row Even Normal (dark #0F172A 10.5pt, white fill, thin light border)
// 8: Input Row Even Text/@ Phone (same as 7, numFmtId=49 '@')
// 9: Input Row Odd Normal (dark #0F172A 10.5pt, subtle tint #F8FAFC fill, thin light border)
// 10: Input Row Odd Text/@ Phone (same as 9, numFmtId=49 '@')
// 11: Guide Step Cell (emerald #065F46 bold 10.5pt, mint #ECFDF5 fill, thin border, wrap)
// 12: Guide Body Cell (dark #0F172A 10.5pt, white fill, thin border, wrap)

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="6">
    <font><sz val="10.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FF064E3B"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF065F46"/><name val="Calibri"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF065F46"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF047857"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="medium"><color rgb="FF047857"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="13">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="49" fontId="4" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="49" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;

function inlineStrCell(ref, val, styleId) {
  if (val === '' || val === null || val === undefined) {
    return `<c r="${ref}" s="${styleId}"/>`;
  }
  return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
}

// Build Sheet 1: People Import
const lastCol = colLetter(COLUMNS.length - 1);
const colDefs = COLUMNS.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('');

const sheet1Rows = [];
// Row 1: Title Banner
sheet1Rows.push(
  `<row r="1" ht="30" customHeight="1">${
    COLUMNS.map((_, cIdx) => inlineStrCell(`${colLetter(cIdx)}1`, cIdx === 0 ? 'Consent Form Platform — People & Caregivers Import Template' : '', 1)).join('')
  }</row>`
);
// Row 2: Friendly Tip Banner
sheet1Rows.push(
  `<row r="2" ht="34" customHeight="1">${
    COLUMNS.map((_, cIdx) => inlineStrCell(
      `${colLetter(cIdx)}2`,
      cIdx === 0 ? 'How to use: Fill in 1 student per row starting from Row 4. Hover over any column header with a red corner mark for tips. Replace or delete the 2 grey "(Sample)" rows before uploading.' : '',
      2
    )).join('')
  }</row>`
);
// Row 3: Headers
sheet1Rows.push(
  `<row r="3" ht="28" customHeight="1">${
    COLUMNS.map((c, cIdx) => {
      const styleId = c.header.includes('*') ? 3 : 4;
      return inlineStrCell(`${colLetter(cIdx)}3`, c.header, styleId);
    }).join('')
  }</row>`
);
// Rows 4-5: Sample rows
SAMPLE_ROWS.forEach((rowVals, idx) => {
  const rNum = 4 + idx;
  sheet1Rows.push(
    `<row r="${rNum}" ht="22" customHeight="1">${
      COLUMNS.map((c, cIdx) => inlineStrCell(`${colLetter(cIdx)}${rNum}`, rowVals[cIdx] || '', c.isPhone ? 6 : 5)).join('')
    }</row>`
  );
});
// Rows 6-105: Clean pre-styled empty input rows (100 rows ready to type)
for (let rNum = 6; rNum <= 105; rNum++) {
  const isOdd = rNum % 2 === 1;
  sheet1Rows.push(
    `<row r="${rNum}" ht="22" customHeight="1">${
      COLUMNS.map((c, cIdx) => {
        const sId = isOdd ? (c.isPhone ? 10 : 9) : (c.isPhone ? 8 : 7);
        return `<c r="${colLetter(cIdx)}${rNum}" s="${sId}"/>`;
      }).join('')
    }</row>`
  );
}

const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${lastCol}105"/>
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A4" sqref="A4"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="21"/>
  <cols>${colDefs}</cols>
  <sheetData>${sheet1Rows.join('')}</sheetData>
  <autoFilter ref="A3:${lastCol}105"/>
  <mergeCells count="2">
    <mergeCell ref="A1:${lastCol}1"/>
    <mergeCell ref="A2:${lastCol}2"/>
  </mergeCells>
  <dataValidations count="1">
    <dataValidation type="list" errorStyle="information" allowBlank="1" showInputMessage="1" showErrorMessage="0" sqref="G4:G105 J4:J105 M4:M105">
      <formula1>"Mother,Father,Parent/Guardian,Guardian,Grandparent,Aunt/Uncle,Helper"</formula1>
    </dataValidation>
  </dataValidations>
  <legacyDrawing r:id="rId1"/>
</worksheet>`;

// Native Excel Comments (xl/comments1.xml) for Row 3 headers
const commentsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <authors><author>Consent Form Platform</author></authors>
  <commentList>
    ${COLUMNS.map((c, cIdx) => `
      <comment ref="${colLetter(cIdx)}3" authorId="0">
        <text>
          <r><rPr><b/><sz val="10"/><color rgb="FF065F46"/><rFont val="Calibri"/></rPr><t xml:space="preserve">${xmlEsc(c.header)}\n</t></r>
          <r><rPr><sz val="9.5"/><color rgb="FF1E293B"/><rFont val="Calibri"/></rPr><t xml:space="preserve">${xmlEsc(c.note)}</t></r>
        </text>
      </comment>
    `).join('')}
  </commentList>
</comments>`;

// VML Drawing so Excel renders the red comment triangles & pop-out note boxes
const vmlShapes = COLUMNS.map((_, cIdx) => {
  const leftCol = cIdx + 1;
  const rightCol = cIdx + 4;
  return `
  <v:shape id="_x0000_s${1025 + cIdx}" type="#_x0000_t202" style="position:absolute;margin-left:0pt;margin-top:0pt;width:210pt;height:96pt;z-index:${cIdx + 1};visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto">
    <v:fill color2="#ffffe1"/>
    <v:shadow on="t" color="black" obscured="t"/>
    <v:path o:connecttype="none"/>
    <v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox>
    <x:ClientData ObjectType="Note">
      <x:MoveWithCells/>
      <x:SizeWithCells/>
      <x:Anchor>${leftCol}, 15, 1, 10, ${rightCol}, 15, 7, 10</x:Anchor>
      <x:AutoFill>False</x:AutoFill>
      <x:Row>2</x:Row>
      <x:Column>${cIdx}</x:Column>
    </x:ClientData>
  </v:shape>`;
}).join('\n');

const vmlDrawingXml = `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
  <o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout>
  <v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe">
    <v:stroke joinstyle="miter"/>
    <v:path gradientshapeok="t" o:connecttype="rect"/>
  </v:shapetype>
  ${vmlShapes}
</xml>`;

// Build Sheet 2: Quick Guide
const sheet2Rows = GUIDE_ROWS.map((r, idx) => {
  const rNum = idx + 1;
  if (idx === 0) {
    return `<row r="1" ht="30" customHeight="1">${inlineStrCell('A1', r[0], 1)}${inlineStrCell('B1', '', 1)}</row>`;
  }
  if (idx === 1) {
    return `<row r="2" ht="24" customHeight="1">${inlineStrCell('A2', r[0], 3)}${inlineStrCell('B2', r[1], 3)}</row>`;
  }
  return `<row r="${rNum}" ht="38" customHeight="1">${inlineStrCell(`A${rNum}`, r[0], 11)}${inlineStrCell(`B${rNum}`, r[1], 12)}</row>`;
});

const sheet2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:B${GUIDE_ROWS.length}"/>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="24"/>
  <cols>
    <col min="1" max="1" width="32" customWidth="1"/>
    <col min="2" max="2" width="82" customWidth="1"/>
  </cols>
  <sheetData>${sheet2Rows.join('')}</sheetData>
  <mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>
</worksheet>`;

const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/comments1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>
</Types>`;

const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="People Import" sheetId="1" r:id="rId1"/>
    <sheet name="Quick Guide" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const sheet1RelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/vmlDrawing1.vml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="../comments1.xml"/>
</Relationships>`;

const zipBuf = createZip([
  { name: '[Content_Types].xml', content: contentTypesXml },
  { name: '_rels/.rels', content: rootRelsXml },
  { name: 'xl/workbook.xml', content: workbookXml },
  { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
  { name: 'xl/styles.xml', content: stylesXml },
  { name: 'xl/worksheets/sheet1.xml', content: sheet1Xml },
  { name: 'xl/worksheets/_rels/sheet1.xml.rels', content: sheet1RelsXml },
  { name: 'xl/worksheets/sheet2.xml', content: sheet2Xml },
  { name: 'xl/comments1.xml', content: commentsXml },
  { name: 'xl/drawings/vmlDrawing1.vml', content: vmlDrawingXml }
]);

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, zipBuf);
console.log(`Generated ${OUT_PATH} (${zipBuf.length} bytes, ${COLUMNS.length} annotated columns)`);
