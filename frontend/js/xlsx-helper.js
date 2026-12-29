// Zero-Dependency Browser Excel (.xlsx) & CSV People Import Parser
// Uses native browser DecompressionStream('deflate-raw') + DOMParser so it works
// offline across Cloudflare Worker, Google AI Studio, and GitHub Pages with zero CDN deps.

async function inflateRaw(uint8) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support built-in Excel decompression. Please save as CSV or use a modern browser.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(uint8);
  writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(outBuf);
}

async function readZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  // Locate End of Central Directory signature 0x06054b50 scanning backwards
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid Excel (.xlsx) file: ZIP directory not found.');

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const decoder = new TextDecoder('utf-8');
  const entries = new Map();
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    // Only decode XML files needed to read sheets/sharedStrings
    if (!name.endsWith('.xml') && !name.endsWith('.rels')) continue;
    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    let uncompressed;
    if (method === 0) uncompressed = slice;
    else if (method === 8) uncompressed = await inflateRaw(slice);
    else continue;

    entries.set(name, decoder.decode(uncompressed));
  }
  return entries;
}

function colRefToIndex(ref) {
  const letters = String(ref || '').replace(/[0-9]/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function parseSharedStrings(xmlText) {
  if (!xmlText) return [];
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const sis = [...doc.getElementsByTagName('si')];
  return sis.map((si) => {
    const tNodes = [...si.getElementsByTagName('t')];
    return tNodes.map((t) => t.textContent || '').join('');
  });
}

function findPrimarySheetPath(entries) {
  const wbXml = entries.get('xl/workbook.xml');
  const relsXml = entries.get('xl/_rels/workbook.xml.rels');
  if (wbXml && relsXml) {
    const wbDoc = new DOMParser().parseFromString(wbXml, 'application/xml');
    const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    const relMap = new Map();
    for (const rel of [...relsDoc.getElementsByTagName('Relationship')]) {
      relMap.set(rel.getAttribute('Id'), rel.getAttribute('Target'));
    }
    const sheets = [...wbDoc.getElementsByTagName('sheet')];
    // Prefer a sheet whose name includes "people" or "import" or "student", else first sheet
    const preferred = sheets.find((s) => /people|import|student|roster/i.test(s.getAttribute('name') || '')) || sheets[0];
    if (preferred) {
      const rId = preferred.getAttribute('r:id') || preferred.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const target = relMap.get(rId) || '';
      if (target) {
        const norm = target.startsWith('/') ? target.slice(1) : (target.startsWith('xl/') ? target : `xl/${target}`);
        if (entries.has(norm)) return norm;
      }
    }
  }
  return entries.has('xl/worksheets/sheet1.xml') ? 'xl/worksheets/sheet1.xml' : [...entries.keys()].find((k) => k.startsWith('xl/worksheets/sheet'));
}

function parseWorksheetRows(sheetXml, sharedStrings) {
  const doc = new DOMParser().parseFromString(sheetXml, 'application/xml');
  const rowEls = [...doc.getElementsByTagName('row')];
  const grid = [];

  for (const rowEl of rowEls) {
    const cells = [...rowEl.getElementsByTagName('c')];
    const rowArr = [];
    for (const c of cells) {
      const ref = c.getAttribute('r') || '';
      const colIdx = ref ? colRefToIndex(ref) : rowArr.length;
      const t = c.getAttribute('t') || '';
      let val = '';

      if (t === 's') {
        const vNode = c.getElementsByTagName('v')[0];
        const sIdx = Number(vNode?.textContent || '');
        val = Number.isNaN(sIdx) ? '' : (sharedStrings[sIdx] ?? '');
      } else if (t === 'inlineStr') {
        val = [...c.getElementsByTagName('t')].map((n) => n.textContent || '').join('');
      } else if (t === 'b') {
        val = c.getElementsByTagName('v')[0]?.textContent === '1' ? 'TRUE' : 'FALSE';
      } else {
        const vNode = c.getElementsByTagName('v')[0];
        val = vNode ? (vNode.textContent || '') : '';
        // If Excel stored a phone number in scientific notation or with trailing .0, keep exact digits where safe
        if (val && /^\d+\.0+$/.test(val)) val = val.replace(/\.0+$/, '');
      }
      rowArr[colIdx] = String(val).trim();
    }
    grid.push(rowArr);
  }
  return grid;
}

function parseCsvText(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
  }
  return rows;
}

function normalizeHeader(h) {
  return String(h || '')
    .toLowerCase()
    .replace(/[*()]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mapGridToPeopleRecords(grid) {
  if (!grid || !grid.length) return { records: [], skippedSamples: 0, warnings: ['File is empty.'] };

  // Find the header row (row containing "student" and "class")
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(grid.length, 12); i++) {
    const norms = (grid[i] || []).map(normalizeHeader);
    const hasStu = norms.some((n) => n.includes('student') || n === 'name' || n === 'full name');
    const hasCls = norms.some((n) => n.includes('class'));
    if (hasStu && hasCls) {
      headerRowIdx = i;
      break;
    }
  }

  // Fallback for headerless CSV (student_name,class,parent1,phone1,parent2,phone2)
  let colMap = null;
  let dataStartIdx = 0;
  if (headerRowIdx >= 0) {
    dataStartIdx = headerRowIdx + 1;
    const headers = (grid[headerRowIdx] || []).map(normalizeHeader);
    colMap = {
      studentName: -1,
      studentCode: -1,
      className: -1,
      grade: -1,
      groups: -1,
      caregivers: new Map() // num -> { nameIdx, phoneIdx, relIdx }
    };

    headers.forEach((h, idx) => {
      if (!h) return;
      if (colMap.studentName < 0 && (h === 'student name' || h === 'student' || h === 'full name' || h === 'name')) {
        colMap.studentName = idx;
      } else if (colMap.studentCode < 0 && (h === 'student code' || h === 'student id' || h === 'id')) {
        colMap.studentCode = idx;
      } else if (colMap.className < 0 && (h === 'class' || h === 'class name')) {
        colMap.className = idx;
      } else if (colMap.grade < 0 && (h === 'level' || h === 'grade' || h === 'year level')) {
        colMap.grade = idx;
      } else if (colMap.groups < 0 && (h === 'group' || h === 'groups' || h === 'cca' || h === 'ccas')) {
        colMap.groups = idx;
      } else {
        // Match Caregiver N / Parent N columns dynamically (unlimited N!)
        const m = h.match(/^(?:caregiver|parent|guardian)\s*(\d+)\s*(.*)$/) || h.match(/^(phone|mobile|whatsapp|role|relationship)\s*(\d+)$/);
        if (m) {
          let num = 1;
          let rest = '';
          if (/^\d+$/.test(m[1])) {
            num = Number(m[1]);
            rest = m[2] || '';
          } else {
            num = Number(m[2] || 1);
            rest = m[1] || '';
          }
          if (!colMap.caregivers.has(num)) colMap.caregivers.set(num, { nameIdx: -1, phoneIdx: -1, relIdx: -1 });
          const slot = colMap.caregivers.get(num);
          if (/(phone|whatsapp|mobile|number|contact|tel)/.test(rest)) slot.phoneIdx = idx;
          else if (/(role|rel|relation)/.test(rest)) slot.relIdx = idx;
          else slot.nameIdx = idx;
        } else if (/(whatsapp|phone|mobile)/.test(h)) {
          if (!colMap.caregivers.has(1)) colMap.caregivers.set(1, { nameIdx: -1, phoneIdx: -1, relIdx: -1 });
          if (colMap.caregivers.get(1).phoneIdx < 0) colMap.caregivers.get(1).phoneIdx = idx;
        } else if (/(caregiver|parent|guardian)/.test(h)) {
          if (!colMap.caregivers.has(1)) colMap.caregivers.set(1, { nameIdx: -1, phoneIdx: -1, relIdx: -1 });
          if (colMap.caregivers.get(1).nameIdx < 0) colMap.caregivers.get(1).nameIdx = idx;
        }
      }
    });
  } else {
    // Positional fallback: Student, Class, Caregiver1, Phone1, Caregiver2, Phone2
    colMap = {
      studentName: 0,
      studentCode: -1,
      className: 1,
      grade: -1,
      groups: -1,
      caregivers: new Map([
        [1, { nameIdx: 2, phoneIdx: 3, relIdx: -1 }],
        [2, { nameIdx: 4, phoneIdx: 5, relIdx: -1 }]
      ])
    };
  }

  const records = [];
  const warnings = [];
  let skippedSamples = 0;
  const cgSlots = [...colMap.caregivers.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);

  for (let r = dataStartIdx; r < grid.length; r++) {
    const row = grid[r] || [];
    if (!row.some((cell) => String(cell || '').trim())) continue;

    const studentName = String(row[colMap.studentName] || '').trim();
    const className = String(row[colMap.className] || '').trim();
    const grade = colMap.grade >= 0 ? String(row[colMap.grade] || '').trim() : '';
    const studentCode = colMap.studentCode >= 0 ? String(row[colMap.studentCode] || '').trim() : '';
    const groupsRaw = colMap.groups >= 0 ? String(row[colMap.groups] || '').trim() : '';
    const groups = groupsRaw ? groupsRaw.split(/[;,]/).map((g) => g.trim()).filter(Boolean) : [];

    // Automatically skip unmodified sample rows
    if (/\(sample\)$/i.test(studentName)) {
      skippedSamples++;
      continue;
    }

    if (!studentName || !className) {
      warnings.push(`Row ${r + 1}: Skipped because Student Name or Class is blank.`);
      continue;
    }

    const caregivers = [];
    for (const slot of cgSlots) {
      const name = slot.nameIdx >= 0 ? String(row[slot.nameIdx] || '').trim() : '';
      const phone = slot.phoneIdx >= 0 ? String(row[slot.phoneIdx] || '').trim() : '';
      const rel = slot.relIdx >= 0 ? String(row[slot.relIdx] || '').trim() : '';
      if (!phone && !name) continue;
      if (!phone) {
        warnings.push(`Row ${r + 1} (${studentName}): Caregiver "${name}" has no WhatsApp number and will be skipped.`);
        continue;
      }
      caregivers.push({
        full_name: name || 'Parent/Guardian',
        phone,
        relationship: rel || 'Parent/Guardian'
      });
    }

    records.push({
      rowNumber: r + 1,
      student_name: studentName,
      student_code: studentCode,
      class_name: className,
      grade,
      groups,
      caregivers
    });
  }

  return { records, skippedSamples, warnings };
}

export async function parsePeopleSpreadsheetFile(file) {
  if (!file) throw new Error('No file selected.');
  const lowerName = String(file.name || '').toLowerCase();

  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const grid = parseCsvText(text);
    return mapGridToPeopleRecords(grid);
  }

  if (lowerName.endsWith('.xlsx')) {
    const buf = await file.arrayBuffer();
    const entries = await readZipEntries(buf);
    const sharedStrings = parseSharedStrings(entries.get('xl/sharedStrings.xml'));
    const sheetPath = findPrimarySheetPath(entries);
    if (!sheetPath || !entries.has(sheetPath)) {
      throw new Error('Could not find a worksheet inside this Excel file.');
    }
    const grid = parseWorksheetRows(entries.get(sheetPath), sharedStrings);
    return mapGridToPeopleRecords(grid);
  }

  throw new Error('Please upload an Excel (.xlsx) or CSV (.csv) file.');
}
