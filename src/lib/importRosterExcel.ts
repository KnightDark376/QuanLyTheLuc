import {readSheet} from 'read-excel-file/browser';
import writeXlsxFile, {type Row} from 'write-excel-file/browser';
import type {BulkSoldierInput, HealthCategory, Soldier, Unit} from '../shared/types.ts';

export interface ParsedImportRow {
  rowNumber: number;
  code: string;
  fullName: string;
  rank: string;
  position: string;
  birthDate: string;
  birthYear: number;
  gender: 'nam' | 'nu';
  companyName: string;
  platoonName: string;
  heightCm: number | null;
  weightKg: number | null;
  healthCategory: HealthCategory;
  healthNote: string;
  payload: BulkSoldierInput | null;
  error: string | null;
}

function normalizeHeader(input: unknown): string {
  return String(input ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeMatch(input: unknown): string {
  return normalizeHeader(input);
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseBirthValue(raw: unknown): {birthDate: string; birthYear: number | null} {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return {birthDate: `${y}-${m}-${d}`, birthYear: y};
  }
  const str = String(raw ?? '').trim();
  if (!str) return {birthDate: '', birthYear: null};

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return {birthDate: str, birthYear: Number(str.slice(0, 4))};
  }
  // DD/MM/YYYY or D/M/YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    const y = Number(dmy[3]);
    return {birthDate: `${y}-${m}-${d}`, birthYear: y};
  }
  // Plain year YYYY
  const yearOnly = str.match(/^(\d{4})$/);
  if (yearOnly) {
    const y = Number(yearOnly[1]);
    return {birthDate: `${y}-01-01`, birthYear: y};
  }
  return {birthDate: '', birthYear: null};
}

function parseHealthCategory(raw: unknown): HealthCategory {
  const norm = normalizeMatch(raw);
  if (!norm || norm.includes('1') || norm.includes('loai 1')) return 'loai_1';
  if (norm.includes('2') || norm.includes('loai 2')) return 'loai_2';
  if (norm.includes('3') || norm.includes('loai 3')) return 'loai_3';
  if (norm.includes('mien')) return 'tam_mien';
  return 'loai_1';
}

function parseGender(raw: unknown): 'nam' | 'nu' {
  const norm = normalizeMatch(raw);
  if (norm === 'nu' || norm === 'female' || norm === 'f') return 'nu';
  return 'nam';
}

function parseOptionalNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(String(raw).trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function downloadRosterTemplateExcel(units: Unit[]): Promise<void> {
  const companies = units.filter((u) => u.type === 'company');
  const platoons = units.filter((u) => u.type === 'platoon');
  const sampleComp = companies[0]?.name || 'Đại đội 1';
  const samplePlat =
    platoons.find((p) => p.parentId === companies[0]?.id)?.name || platoons[0]?.name || 'Trung đội 1';

  const headerStyle = {
    fontWeight: 'bold' as const,
    color: '#FFFFFF',
    backgroundColor: '#7C1D1B',
    align: 'center' as const,
    borderStyle: 'thin' as const,
    borderColor: '#5B1312',
  };

  const rows: Row[] = [
    [
      {value: 'Mã QN', ...headerStyle},
      {value: 'Họ và tên', ...headerStyle},
      {value: 'Cấp bậc', ...headerStyle},
      {value: 'Chức vụ', ...headerStyle},
      {value: 'Ngày sinh', ...headerStyle},
      {value: 'Giới tính', ...headerStyle},
      {value: 'Đại đội', ...headerStyle},
      {value: 'Trung đội', ...headerStyle},
      {value: 'Chiều cao (cm)', ...headerStyle},
      {value: 'Cân nặng (kg)', ...headerStyle},
      {value: 'Sức khỏe', ...headerStyle},
      {value: 'Ghi chú sức khỏe', ...headerStyle},
    ],
    [
      {value: 'QN-801', type: String},
      {value: 'Nguyễn Văn Hùng', type: String},
      {value: 'Binh nhất', type: String},
      {value: 'Chiến sĩ', type: String},
      {value: '15/05/2004', type: String},
      {value: 'Nam', type: String},
      {value: sampleComp, type: String},
      {value: samplePlat, type: String},
      {value: 172, type: Number},
      {value: 65, type: Number},
      {value: 'Loại 1', type: String},
      {value: '', type: String},
    ],
    [
      {value: 'QN-802', type: String},
      {value: 'Trần Quốc Bảo', type: String},
      {value: 'Hạ sĩ', type: String},
      {value: 'Tiểu đội trưởng', type: String},
      {value: '2003-08-20', type: String},
      {value: 'Nam', type: String},
      {value: sampleComp, type: String},
      {value: samplePlat, type: String},
      {value: 170, type: Number},
      {value: 63, type: Number},
      {value: 'Loại 1', type: String},
      {value: '', type: String},
    ],
  ];

  await writeXlsxFile(rows, {
    sheet: 'DanhSachQuanNhan',
    orientation: 'landscape',
    columns: [
      {width: 12},
      {width: 24},
      {width: 14},
      {width: 18},
      {width: 14},
      {width: 11},
      {width: 18},
      {width: 16},
      {width: 15},
      {width: 15},
      {width: 13},
      {width: 24},
    ],
  }).toFile('Mau_Nhap_Quan_Nhan_TSQCB.xlsx');
}

export async function parseRosterImportFile(
  file: File,
  existingSoldiers: Soldier[],
  units: Unit[],
  restrictedCompanyId: string | null
): Promise<{rows: ParsedImportRow[]; validPayloads: BulkSoldierInput[]}> {
  const lowerName = file.name.toLowerCase();
  let rawRows: unknown[][];

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    const text = (await file.text()).replace(/^\uFEFF/, '');
    rawRows = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => parseCsvLine(line));
  } else {
    rawRows = await readSheet(file);
  }

  if (rawRows.length < 2) {
    throw new Error('File không có dữ liệu quân nhân (cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu).');
  }

  // Locate header row (first row containing code/name keywords)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, rawRows.length); i++) {
    const norms = rawRows[i].map(normalizeHeader);
    if (norms.some((h) => h.includes('ho') && h.includes('ten'))) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = rawRows[headerRowIdx].map(normalizeHeader);
  const colIndex = (matchers: string[]): number =>
    headers.findIndex((h) => matchers.some((m) => h === m || h.includes(m)));

  const idxCode = colIndex(['ma qn', 'ma quan nhan', 'ma so', 'code']);
  const idxName = colIndex(['ho va ten', 'ho ten', 'fullname']);
  const idxRank = colIndex(['cap bac', 'rank']);
  const idxPos = colIndex(['chuc vu', 'position']);
  const idxBirth = colIndex(['ngay sinh', 'nam sinh', 'sinh nam', 'birthdate']);
  const idxGender = colIndex(['gioi tinh', 'gender']);
  const idxComp = colIndex(['dai doi', 'don vi', 'company']);
  const idxPlat = colIndex(['trung doi', 'platoon']);
  const idxHeight = colIndex(['chieu cao', 'height']);
  const idxWeight = colIndex(['can nang', 'weight']);
  const idxHealth = colIndex(['suc khoe', 'phan loai sk', 'health']);
  const idxNote = colIndex(['ghi chu', 'note']);

  if (idxCode < 0 || idxName < 0) {
    throw new Error(
      'Không nhận diện được cột "Mã QN" và "Họ và tên". Vui lòng tải và sử dụng file mẫu Excel (.xlsx).'
    );
  }

  const companies = units.filter((u) => u.type === 'company');
  const platoons = units.filter((u) => u.type === 'platoon');
  const existingCodes = new Set(existingSoldiers.map((s) => s.code.trim().toLowerCase()));
  const seenFileCodes = new Set<string>();
  const currentYear = new Date().getFullYear();

  const findCompany = (val: unknown): Unit | undefined => {
    const norm = normalizeMatch(val);
    if (!norm) {
      if (restrictedCompanyId) return companies.find((c) => c.id === restrictedCompanyId);
      return companies.length === 1 ? companies[0] : undefined;
    }
    return companies.find(
      (c) =>
        normalizeMatch(c.name) === norm ||
        normalizeMatch(c.code) === norm ||
        normalizeMatch(c.name).includes(norm) ||
        norm.includes(normalizeMatch(c.name))
    );
  };

  const findPlatoon = (val: unknown, companyId: string): Unit | undefined => {
    const norm = normalizeMatch(val);
    if (!norm) return undefined;
    return platoons.find(
      (p) =>
        p.parentId === companyId &&
        (normalizeMatch(p.name) === norm ||
          normalizeMatch(p.code) === norm ||
          normalizeMatch(p.name).includes(norm))
    );
  };

  const rows: ParsedImportRow[] = [];
  const validPayloads: BulkSoldierInput[] = [];

  for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!r || r.every((cell) => String(cell ?? '').trim() === '')) continue;

    const code = String(r[idxCode] ?? '').trim();
    const fullName = String(r[idxName] ?? '').trim();
    const rank = idxRank >= 0 ? String(r[idxRank] ?? '').trim() || 'Binh nhất' : 'Binh nhất';
    const position = idxPos >= 0 ? String(r[idxPos] ?? '').trim() || 'Chiến sĩ' : 'Chiến sĩ';
    const {birthDate, birthYear} =
      idxBirth >= 0 ? parseBirthValue(r[idxBirth]) : {birthDate: '2003-01-01', birthYear: 2003};
    const gender = idxGender >= 0 ? parseGender(r[idxGender]) : 'nam';
    const rawComp = idxComp >= 0 ? String(r[idxComp] ?? '').trim() : '';
    const rawPlat = idxPlat >= 0 ? String(r[idxPlat] ?? '').trim() : '';
    const heightCm = idxHeight >= 0 ? parseOptionalNumber(r[idxHeight]) : null;
    const weightKg = idxWeight >= 0 ? parseOptionalNumber(r[idxWeight]) : null;
    const healthCategory = idxHealth >= 0 ? parseHealthCategory(r[idxHealth]) : 'loai_1';
    const healthNote = idxNote >= 0 ? String(r[idxNote] ?? '').trim() : '';

    const errors: string[] = [];
    if (!code) errors.push('Thiếu Mã QN');
    if (!fullName) errors.push('Thiếu Họ và tên');

    const codeKey = code.toLowerCase();
    if (code && existingCodes.has(codeKey)) {
      errors.push('Mã QN đã tồn tại trong danh sách');
    } else if (code && seenFileCodes.has(codeKey)) {
      errors.push('Trùng Mã QN trong file');
    }
    if (code) seenFileCodes.add(codeKey);

    const resolvedBirthYear = birthYear ?? 2003;
    if (birthYear === null || birthYear < 1950 || birthYear > currentYear - 15) {
      errors.push('Ngày/năm sinh không hợp lệ');
    }

    const matchedComp = findCompany(rawComp);
    if (!matchedComp) {
      errors.push(rawComp ? `Không tìm thấy Đại đội "${rawComp}"` : 'Thiếu tên Đại đội');
    } else if (restrictedCompanyId && matchedComp.id !== restrictedCompanyId) {
      errors.push('Ngoài phạm vi Đại đội được phân công');
    }

    const matchedPlat = matchedComp ? findPlatoon(rawPlat, matchedComp.id) : undefined;

    const payload: BulkSoldierInput | null =
      errors.length === 0 && matchedComp
        ? {
            code,
            fullName,
            rank,
            position,
            birthYear: resolvedBirthYear,
            birthDate: birthDate || `${resolvedBirthYear}-01-01`,
            gender,
            companyId: matchedComp.id,
            platoonId: matchedPlat?.id || null,
            heightCm,
            weightKg,
            healthCategory,
            healthNote,
          }
        : null;

    if (payload) validPayloads.push(payload);

    rows.push({
      rowNumber: i + 1,
      code,
      fullName,
      rank,
      position,
      birthDate: birthDate || String(resolvedBirthYear),
      birthYear: resolvedBirthYear,
      gender,
      companyName: matchedComp?.name || rawComp || '—',
      platoonName: matchedPlat?.name || rawPlat || '—',
      heightCm,
      weightKg,
      healthCategory,
      healthNote,
      payload,
      error: errors.length > 0 ? errors.join('; ') : null,
    });
  }

  return {rows, validPayloads};
}
