import writeXlsxFile, {type Cell, type Row, type Sheet} from 'write-excel-file/browser';
import {
  GRADE_LABELS,
  HEALTH_CATEGORY_LABELS,
  evaluateOverallSoldierGrade,
  formatBirthDate,
  formatDateVi,
} from '../shared/scoring.ts';
import type {
  Exercise,
  GradeLevel,
  Soldier,
  SystemSettings,
  TestResult,
  TestSession,
  Unit,
} from '../shared/types.ts';

function groupExercisesByCategory(
  exercises: Exercise[]
): Array<{category: string; items: Exercise[]}> {
  const groups: Array<{category: string; items: Exercise[]}> = [];
  const byCat = new Map<string, {category: string; items: Exercise[]}>();
  for (const ex of exercises) {
    const cat = ex.category || 'Nội dung khác';
    const existing = byCat.get(cat);
    if (existing) {
      existing.items.push(ex);
    } else {
      const grp = {category: cat, items: [ex]};
      byCat.set(cat, grp);
      groups.push(grp);
    }
  }
  return groups;
}

const CELL_BORDER = {
  borderColor: '#333333',
  borderStyle: 'thin' as const,
};

function formatResultCell(res: TestResult | undefined): string {
  if (!res) return '—';
  if (res.isExempt) return 'Miễn';
  return res.displayValue ? `${res.displayValue} (${GRADE_LABELS[res.grade]})` : '—';
}

function buildSingleSessionSheetRows(params: {
  settings: SystemSettings;
  titleLine: string;
  subtitleLine: string;
  soldiers: Soldier[];
  unitMap: Map<string, string>;
  exercises: Exercise[];
  evalExercises: Exercise[];
  sessionResults: TestResult[];
}): {rows: Row[]; columns: Array<{width: number}>} {
  const {
    settings,
    titleLine,
    subtitleLine,
    soldiers,
    unitMap,
    exercises,
    evalExercises,
    sessionResults,
  } = params;

  const categoryGroups = groupExercisesByCategory(exercises);
  const rows: Row[] = [];

  rows.push([{value: settings.parentUnitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: settings.unitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: titleLine, fontWeight: 'bold'}]);
  rows.push([{value: subtitleLine}]);
  rows.push([]);

  // 2-row merged header: TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị | [Nhóm tiêu chuẩn -> Tên nội dung kiểm tra] | Xếp loại chung
  // (No "Lần 1 / Lần 2..." row for single-session export)
  const headerStyle = {
    fontWeight: 'bold' as const,
    backgroundColor: '#7C1D1B',
    textColor: '#FFFFFF',
    align: 'center' as const,
    alignVertical: 'center' as const,
    wrap: true,
    ...CELL_BORDER,
  };

  const groupHeaderRow: Row = [
    {value: 'TT', ...headerStyle, rowSpan: 2},
    {value: 'Họ và tên', ...headerStyle, rowSpan: 2},
    {value: 'Cấp bậc', ...headerStyle, rowSpan: 2},
    {value: 'Chức vụ', ...headerStyle, rowSpan: 2},
    {value: 'Đơn vị', ...headerStyle, rowSpan: 2},
  ];
  const exerciseHeaderRow: Row = [null, null, null, null, null];

  categoryGroups.forEach((grp, gIdx) => {
    const bg = gIdx % 2 === 0 ? '#5B1312' : '#7C1D1B';
    const subBg = gIdx % 2 === 0 ? '#F4ECD8' : '#EDE2C6';
    groupHeaderRow.push({
      value: grp.category,
      fontWeight: 'bold',
      backgroundColor: bg,
      textColor: '#FFFFFF',
      align: 'center',
      alignVertical: 'center',
      wrap: true,
      ...CELL_BORDER,
      ...(grp.items.length > 1 ? {columnSpan: grp.items.length} : {}),
    });
    for (let i = 1; i < grp.items.length; i++) {
      groupHeaderRow.push(null);
    }

    for (const ex of grp.items) {
      exerciseHeaderRow.push({
        value: ex.name,
        fontWeight: 'bold',
        backgroundColor: subBg,
        textColor: '#3A1B12',
        align: 'center',
        alignVertical: 'center',
        wrap: true,
        ...CELL_BORDER,
      });
    }
  });

  groupHeaderRow.push({
    value: 'Xếp loại chung',
    ...headerStyle,
    rowSpan: 2,
  });
  exerciseHeaderRow.push(null);

  rows.push(groupHeaderRow);
  rows.push(exerciseHeaderRow);

  const orderedExercises = categoryGroups.flatMap((grp) => grp.items);

  soldiers.forEach((s, idx) => {
    const sResults = sessionResults.filter((r) => r.soldierId === s.id);
    const byEx = new Map(sResults.map((r) => [r.exerciseId, r]));
    const overall = evaluateOverallSoldierGrade(s, sResults, evalExercises);
    const companyName = unitMap.get(s.companyId) || '';
    const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
    const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

    rows.push([
      {value: idx + 1, align: 'center', alignVertical: 'center', ...CELL_BORDER},
      {value: s.fullName, alignVertical: 'center', ...CELL_BORDER},
      {value: s.rank, align: 'center', alignVertical: 'center', ...CELL_BORDER},
      {value: s.position || '', alignVertical: 'center', ...CELL_BORDER},
      {value: unitLabel, alignVertical: 'center', ...CELL_BORDER},
      ...orderedExercises.map((ex) => ({
        value: formatResultCell(byEx.get(ex.id)),
        align: 'center' as const,
        alignVertical: 'center' as const,
        ...CELL_BORDER,
      })),
      {
        value: GRADE_LABELS[overall.grade],
        fontWeight: 'bold',
        align: 'center',
        alignVertical: 'center',
        ...CELL_BORDER,
      },
    ]);
  });

  const columns = [
    {width: 6},
    {width: 24},
    {width: 14},
    {width: 18},
    {width: 28},
    ...orderedExercises.map(() => ({width: 18})),
    {width: 16},
  ];

  return {rows, columns};
}

export async function exportSessionToExcel(params: {
  settings: SystemSettings;
  session: TestSession;
  soldiers: Soldier[];
  units: Unit[];
  exercises: Exercise[];
  allExercises?: Exercise[];
  results: TestResult[];
  roundLabel?: string;
  standardSetName?: string;
}): Promise<void> {
  const {
    settings,
    session,
    soldiers,
    units,
    exercises,
    allExercises,
    results,
    standardSetName,
  } = params;
  const evalExercises = allExercises && allExercises.length > 0 ? allExercises : exercises;
  const unitMap = new Map(units.map((u) => [u.id, u.name]));
  const sessionResults = results.filter((r) => r.sessionId === session.id);

  const {rows, columns} = buildSingleSessionSheetRows({
    settings,
    titleLine: `BẢNG TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC — ${session.title.toUpperCase()}`,
    subtitleLine: `Ngày kiểm tra: ${formatDateVi(session.date)} | Địa điểm: ${session.location || 'Thao trường đơn vị'}${standardSetName ? ` | Bộ tiêu chuẩn: ${standardSetName}` : ''}`,
    soldiers,
    unitMap,
    exercises,
    evalExercises,
    sessionResults,
  });

  const safeSlug = session.date.replace(/[^0-9-]/g, '') || 'baocao';
  await writeXlsxFile(rows, {
    columns,
    sheet: 'KetQuaTheLuc',
    orientation: 'landscape',
  }).toFile(`Ket-qua-the-luc-${safeSlug}.xlsx`);
}

export async function exportMonthlyPeriodicReportToExcel(params: {
  settings: SystemSettings;
  monthKey: string;
  monthLabel: string;
  rounds: Array<{session: TestSession; roundNumber: number; standardSetName?: string}>;
  soldiers: Soldier[];
  units: Unit[];
  exercises: Exercise[];
  allExercises: Exercise[];
  results: TestResult[];
}): Promise<void> {
  const {settings, monthKey, monthLabel, rounds, soldiers, units, exercises, allExercises, results} =
    params;
  const unitMap = new Map(units.map((u) => [u.id, u.name]));
  const categoryGroups = groupExercisesByCategory(exercises);
  const roundCount = rounds.length;

  const roundSummaries = rounds
    .map(
      (r) =>
        `Lần ${r.roundNumber} (${formatDateVi(r.session.date)}${r.standardSetName ? ` — ${r.standardSetName}` : ''})`
    )
    .join(', ');

  // Sheet 1: 3-row merged header matching the official monthly template:
  // TT | Họ và tên | Cấp bậc | Chức vụ | Đơn vị | [Nhóm tiêu chuẩn -> Tên nội dung kiểm tra -> Lần 1, Lần 2, ...] | Tổng kết tháng
  const summaryRows: Row[] = [];
  summaryRows.push([{value: settings.parentUnitName.toUpperCase(), fontWeight: 'bold'}]);
  summaryRows.push([{value: settings.unitName.toUpperCase(), fontWeight: 'bold'}]);
  summaryRows.push([
    {
      value: `BÁO CÁO TỔNG HỢP KIỂM TRA THỂ LỰC ĐỊNH KỲ ${monthLabel.toUpperCase()}`,
      fontWeight: 'bold',
    },
  ]);
  summaryRows.push([
    {
      value: `Gồm ${roundCount} lần kiểm tra định kỳ trong tháng: ${roundSummaries}`,
    },
  ]);
  summaryRows.push([]);

  const fixedHeaderStyle = {
    fontWeight: 'bold' as const,
    backgroundColor: '#7C1D1B',
    textColor: '#FFFFFF',
    align: 'center' as const,
    alignVertical: 'center' as const,
    wrap: true,
    ...CELL_BORDER,
  };

  const catHeaderRow: Row = [
    {value: 'TT', ...fixedHeaderStyle, rowSpan: 3},
    {value: 'Họ và tên', ...fixedHeaderStyle, rowSpan: 3},
    {value: 'Cấp bậc', ...fixedHeaderStyle, rowSpan: 3},
    {value: 'Chức vụ', ...fixedHeaderStyle, rowSpan: 3},
    {value: 'Đơn vị', ...fixedHeaderStyle, rowSpan: 3},
  ];
  const exHeaderRow: Row = [null, null, null, null, null];
  const roundHeaderRow: Row = [null, null, null, null, null];

  categoryGroups.forEach((grp, gIdx) => {
    const catBg = gIdx % 2 === 0 ? '#5B1312' : '#7C1D1B';
    const exBg = gIdx % 2 === 0 ? '#F4ECD8' : '#EDE2C6';
    const roundBg = gIdx % 2 === 0 ? '#FFFDF8' : '#F8F2E2';
    const catSpan = grp.items.length * roundCount;

    catHeaderRow.push({
      value: grp.category,
      fontWeight: 'bold',
      backgroundColor: catBg,
      textColor: '#FFFFFF',
      align: 'center',
      alignVertical: 'center',
      wrap: true,
      ...CELL_BORDER,
      ...(catSpan > 1 ? {columnSpan: catSpan} : {}),
    });
    for (let i = 1; i < catSpan; i++) {
      catHeaderRow.push(null);
    }

    grp.items.forEach((ex) => {
      exHeaderRow.push({
        value: ex.name,
        fontWeight: 'bold',
        backgroundColor: exBg,
        textColor: '#3A1B12',
        align: 'center',
        alignVertical: 'center',
        wrap: true,
        ...CELL_BORDER,
        ...(roundCount > 1 ? {columnSpan: roundCount} : {}),
      });
      for (let i = 1; i < roundCount; i++) {
        exHeaderRow.push(null);
      }

      rounds.forEach((r) => {
        roundHeaderRow.push({
          value: `Lần ${r.roundNumber}`,
          fontWeight: 'bold',
          backgroundColor: roundBg,
          textColor: '#4A2F24',
          align: 'center',
          alignVertical: 'center',
          ...CELL_BORDER,
        });
      });
    });
  });

  catHeaderRow.push({
    value: 'Tổng kết tháng',
    ...fixedHeaderStyle,
    rowSpan: 3,
  });
  exHeaderRow.push(null);
  roundHeaderRow.push(null);

  summaryRows.push(catHeaderRow);
  summaryRows.push(exHeaderRow);
  summaryRows.push(roundHeaderRow);

  // Pre-index results by (sessionId::soldierId::exerciseId) for fast lookup
  const resultIndex = new Map<string, TestResult>();
  for (const res of results) {
    resultIndex.set(`${res.sessionId}::${res.soldierId}::${res.exerciseId}`, res);
  }

  soldiers.forEach((s, idx) => {
    const companyName = unitMap.get(s.companyId) || '';
    const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
    const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

    const row: Cell[] = [
      {value: idx + 1, align: 'center', alignVertical: 'center', ...CELL_BORDER},
      {value: s.fullName, alignVertical: 'center', ...CELL_BORDER},
      {value: s.rank, align: 'center', alignVertical: 'center', ...CELL_BORDER},
      {value: s.position || '', alignVertical: 'center', ...CELL_BORDER},
      {value: unitLabel, alignVertical: 'center', ...CELL_BORDER},
    ];

    let latestGraded: GradeLevel = 'chua_nhap';
    rounds.forEach((r) => {
      const sResults = results.filter(
        (res) => res.sessionId === r.session.id && res.soldierId === s.id
      );
      const overall = evaluateOverallSoldierGrade(s, sResults, allExercises);
      if (overall.grade !== 'chua_nhap') {
        latestGraded = overall.grade;
      }
    });

    categoryGroups.forEach((grp) => {
      grp.items.forEach((ex) => {
        rounds.forEach((r) => {
          const res = resultIndex.get(`${r.session.id}::${s.id}::${ex.id}`);
          row.push({
            value: formatResultCell(res),
            align: 'center',
            alignVertical: 'center',
            ...CELL_BORDER,
          });
        });
      });
    });

    row.push({
      value: GRADE_LABELS[latestGraded],
      fontWeight: 'bold',
      align: 'center',
      alignVertical: 'center',
      ...CELL_BORDER,
    });

    summaryRows.push(row);
  });

  const summaryColumns = [
    {width: 6},
    {width: 24},
    {width: 14},
    {width: 18},
    {width: 26},
    ...exercises.flatMap(() => rounds.map(() => ({width: 15}))),
    {width: 16},
  ];

  const [yyyy, mm] = monthKey.split('-');
  const sheets: Sheet<File | Blob>[] = [
    {
      sheet: `TongHop_T${mm}-${yyyy}`.slice(0, 31),
      data: summaryRows,
      columns: summaryColumns,
      orientation: 'landscape',
    },
  ];

  // Dedicated sheet per periodic round in the selected month (2-row header without Lần row)
  rounds.forEach((r) => {
    const sesResults = results.filter((res) => res.sessionId === r.session.id);
    const {rows: rRows, columns: rColumns} = buildSingleSessionSheetRows({
      settings,
      titleLine: `KẾT QUẢ KIỂM TRA ĐỊNH KỲ ${monthLabel.toUpperCase()} — LẦN ${r.roundNumber} (${r.session.title.toUpperCase()})`,
      subtitleLine: `Ngày kiểm tra: ${formatDateVi(r.session.date)} | Địa điểm: ${r.session.location || 'Thao trường đơn vị'}${r.standardSetName ? ` | Bộ tiêu chuẩn: ${r.standardSetName}` : ''}`,
      soldiers,
      unitMap,
      exercises,
      evalExercises: allExercises,
      sessionResults: sesResults,
    });

    const dateTag = formatDateVi(r.session.date).replace(/\//g, '-');
    sheets.push({
      sheet: `Lan${r.roundNumber}_${dateTag}`.slice(0, 31),
      data: rRows,
      columns: rColumns,
      orientation: 'landscape',
    });
  });

  await writeXlsxFile(sheets).toFile(`Bao-cao-dinh-ky-thang-${mm}-${yyyy}.xlsx`);
}

export async function exportRosterToExcel(params: {
  settings: SystemSettings;
  soldiers: Soldier[];
  units: Unit[];
  exercises: Exercise[];
  latestSession: TestSession | undefined;
  results: TestResult[];
}): Promise<void> {
  const {settings, soldiers, units, exercises, latestSession, results} = params;
  const unitMap = new Map(units.map((u) => [u.id, u.name]));
  const latestResults = latestSession
    ? results.filter((r) => r.sessionId === latestSession.id)
    : [];

  const rows: Row[] = [];
  const today = new Date().toISOString().slice(0, 10);

  rows.push([{value: settings.parentUnitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: settings.unitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: 'DANH SÁCH HỒ SƠ QUÂN NHÂN THEO BIÊN CHẾ', fontWeight: 'bold'}]);
  rows.push([
    {
      value: `Ngày xuất: ${today} | Tổng quân số: ${soldiers.length}${
        latestSession ? ` | Đợt gần nhất: ${latestSession.title} (${latestSession.date})` : ''
      }`,
    },
  ]);
  rows.push([]);

  const headerRow: Row = [
    {value: 'STT', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Mã QN', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Họ và tên', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', ...CELL_BORDER},
    {value: 'Quân hàm', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', ...CELL_BORDER},
    {value: 'Chức vụ', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', ...CELL_BORDER},
    {value: 'Giới tính', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Ngày sinh', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Đơn vị', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', ...CELL_BORDER},
    {value: 'Chiều cao (cm)', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Cân nặng (kg)', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Sức khỏe', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', ...CELL_BORDER},
    {value: 'Kết quả đợt gần nhất', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', ...CELL_BORDER},
    {value: 'Ghi chú y tế', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', ...CELL_BORDER},
  ];
  rows.push(headerRow);

  soldiers.forEach((s, idx) => {
    const sResults = latestResults.filter((r) => r.soldierId === s.id);
    const overall = evaluateOverallSoldierGrade(s, sResults, exercises);
    const companyName = unitMap.get(s.companyId) || '';
    const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
    const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

    rows.push([
      {value: idx + 1, align: 'center', ...CELL_BORDER},
      {value: s.code, align: 'center', ...CELL_BORDER},
      {value: s.fullName, ...CELL_BORDER},
      {value: s.rank, ...CELL_BORDER},
      {value: s.position || '', ...CELL_BORDER},
      {value: s.gender === 'nu' ? 'Nữ' : 'Nam', align: 'center', ...CELL_BORDER},
      {value: formatBirthDate(s.birthDate, s.birthYear), align: 'center', ...CELL_BORDER},
      {value: unitLabel, ...CELL_BORDER},
      {value: s.heightCm ?? '—', align: 'center', ...CELL_BORDER},
      {value: s.weightKg ?? '—', align: 'center', ...CELL_BORDER},
      {value: HEALTH_CATEGORY_LABELS[s.healthCategory], ...CELL_BORDER},
      {value: GRADE_LABELS[overall.grade], fontWeight: 'bold', align: 'center', ...CELL_BORDER},
      {value: s.healthNote || '', ...CELL_BORDER},
    ]);
  });

  const columns = [
    {width: 6},
    {width: 11},
    {width: 24},
    {width: 16},
    {width: 18},
    {width: 10},
    {width: 13},
    {width: 28},
    {width: 14},
    {width: 14},
    {width: 18},
    {width: 20},
    {width: 28},
  ];

  await writeXlsxFile(rows, {
    columns,
    sheet: 'DanhSachQuanNhan',
    orientation: 'landscape',
  }).toFile(`Danh-sach-quan-nhan-${today}.xlsx`);
}
