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

export async function exportSessionToExcel(params: {
  settings: SystemSettings;
  session: TestSession;
  soldiers: Soldier[];
  units: Unit[];
  exercises: Exercise[];
  results: TestResult[];
  roundLabel?: string;
}): Promise<void> {
  const {settings, session, soldiers, units, exercises, results, roundLabel} = params;
  const unitMap = new Map(units.map((u) => [u.id, u.name]));
  const sessionResults = results.filter((r) => r.sessionId === session.id);

  const rows: Row[] = [];

  rows.push([{value: settings.parentUnitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: settings.unitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([
    {
      value: `BẢNG TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC — ${session.title.toUpperCase()}`,
      fontWeight: 'bold',
    },
  ]);
  rows.push([
    {
      value: `${roundLabel ? `${roundLabel} | ` : ''}Ngày kiểm tra: ${formatDateVi(session.date)} | Địa điểm: ${session.location || 'Thao trường đơn vị'}`,
    },
  ]);
  rows.push([]);

  const headerRow: Row = [
    {value: 'STT', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Mã QN', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Họ và tên', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Quân hàm', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Đơn vị', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Ngày sinh', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    ...exercises.map((ex) => ({
      value: ex.name,
      fontWeight: 'bold' as const,
      backgroundColor: '#7C1D1B',
      textColor: '#FFFFFF',
      align: 'center' as const,
    })),
    {value: 'Xếp loại chung', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
  ];
  rows.push(headerRow);

  soldiers.forEach((s, idx) => {
    const sResults = sessionResults.filter((r) => r.soldierId === s.id);
    const byEx = new Map(sResults.map((r) => [r.exerciseId, r]));
    const overall = evaluateOverallSoldierGrade(s, sResults, exercises);
    const companyName = unitMap.get(s.companyId) || '';
    const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
    const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

    rows.push([
      {value: idx + 1, align: 'center'},
      {value: s.code, align: 'center'},
      {value: s.fullName},
      {value: s.rank},
      {value: unitLabel},
      {value: formatBirthDate(s.birthDate, s.birthYear), align: 'center'},
      ...exercises.map((ex) => {
        const res = byEx.get(ex.id);
        if (!res) return {value: '—', align: 'center' as const};
        if (res.isExempt) return {value: 'Miễn', align: 'center' as const};
        return {
          value: res.displayValue ? `${res.displayValue} (${GRADE_LABELS[res.grade]})` : '—',
          align: 'center' as const,
        };
      }),
      {
        value: GRADE_LABELS[overall.grade],
        fontWeight: 'bold',
        align: 'center',
      },
    ]);
  });

  const columns = [
    {width: 6},
    {width: 11},
    {width: 24},
    {width: 15},
    {width: 28},
    {width: 13},
    ...exercises.map(() => ({width: 18})),
    {width: 16},
  ];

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
  rounds: Array<{session: TestSession; roundNumber: number}>;
  soldiers: Soldier[];
  units: Unit[];
  exercises: Exercise[];
  allExercises: Exercise[];
  results: TestResult[];
}): Promise<void> {
  const {settings, monthKey, monthLabel, rounds, soldiers, units, exercises, allExercises, results} = params;
  const unitMap = new Map(units.map((u) => [u.id, u.name]));

  const roundSummaries = rounds
    .map((r) => `Lần ${r.roundNumber} (${formatDateVi(r.session.date)})`)
    .join(', ');

  // Sheet 1: Consolidated monthly summary containing ALL rounds in the selected month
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
      value: `Gồm ${rounds.length} lần kiểm tra định kỳ trong tháng: ${roundSummaries}`,
    },
  ]);
  summaryRows.push([]);

  const groupHeaderRow: Row = [
    {value: 'STT', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', alignVertical: 'center', rowSpan: 2},
    {value: 'Mã QN', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center', alignVertical: 'center', rowSpan: 2},
    {value: 'Họ và tên', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', alignVertical: 'center', rowSpan: 2},
    {value: 'Quân hàm', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', alignVertical: 'center', rowSpan: 2},
    {value: 'Đơn vị', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', alignVertical: 'center', rowSpan: 2},
  ];

  const subHeaderRow: Row = [null, null, null, null, null];

  const roundBlockWidth = exercises.length + 1;
  rounds.forEach((r, rIdx) => {
    const bg = rIdx % 2 === 0 ? '#5B1312' : '#7C1D1B';
    const subBg = rIdx % 2 === 0 ? '#F4ECD8' : '#EDE2C6';
    groupHeaderRow.push({
      value: `Lần ${r.roundNumber} (${formatDateVi(r.session.date)})`,
      fontWeight: 'bold',
      backgroundColor: bg,
      textColor: '#FFFFFF',
      align: 'center',
      columnSpan: roundBlockWidth,
    });
    for (let i = 1; i < roundBlockWidth; i++) {
      groupHeaderRow.push(null);
    }

    exercises.forEach((ex) => {
      subHeaderRow.push({
        value: ex.name,
        fontWeight: 'bold',
        backgroundColor: subBg,
        textColor: '#3A1B12',
        align: 'center',
      });
    });
    subHeaderRow.push({
      value: `XL Lần ${r.roundNumber}`,
      fontWeight: 'bold',
      backgroundColor: subBg,
      textColor: '#7C1D1B',
      align: 'center',
    });
  });

  groupHeaderRow.push({
    value: 'Tổng kết tháng',
    fontWeight: 'bold',
    backgroundColor: '#7C1D1B',
    textColor: '#FFFFFF',
    align: 'center',
    alignVertical: 'center',
    rowSpan: 2,
  });
  subHeaderRow.push(null);

  summaryRows.push(groupHeaderRow);
  summaryRows.push(subHeaderRow);

  soldiers.forEach((s, idx) => {
    const companyName = unitMap.get(s.companyId) || '';
    const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
    const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

    const row: Cell[] = [
      {value: idx + 1, align: 'center'},
      {value: s.code, align: 'center'},
      {value: s.fullName},
      {value: s.rank},
      {value: unitLabel},
    ];

    let latestGraded: GradeLevel = 'chua_nhap';

    rounds.forEach((r) => {
      const sResults = results.filter((res) => res.sessionId === r.session.id && res.soldierId === s.id);
      const byEx = new Map(sResults.map((res) => [res.exerciseId, res]));
      const overall = evaluateOverallSoldierGrade(s, sResults, allExercises);
      if (overall.grade !== 'chua_nhap') {
        latestGraded = overall.grade;
      }

      exercises.forEach((ex) => {
        const res = byEx.get(ex.id);
        if (!res) {
          row.push({value: '—', align: 'center'});
        } else if (res.isExempt) {
          row.push({value: 'Miễn', align: 'center'});
        } else {
          row.push({
            value: res.displayValue ? `${res.displayValue} (${GRADE_LABELS[res.grade]})` : '—',
            align: 'center',
          });
        }
      });

      row.push({
        value: GRADE_LABELS[overall.grade],
        fontWeight: 'bold',
        align: 'center',
      });
    });

    row.push({
      value: GRADE_LABELS[latestGraded],
      fontWeight: 'bold',
      align: 'center',
    });

    summaryRows.push(row);
  });

  const summaryColumns = [
    {width: 6},
    {width: 11},
    {width: 24},
    {width: 15},
    {width: 26},
    ...rounds.flatMap(() => [...exercises.map(() => ({width: 17})), {width: 14}]),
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

  // Dedicated sheet for each individual periodic round in the selected month
  rounds.forEach((r) => {
    const sesResults = results.filter((res) => res.sessionId === r.session.id);
    const rRows: Row[] = [];
    rRows.push([{value: settings.parentUnitName.toUpperCase(), fontWeight: 'bold'}]);
    rRows.push([{value: settings.unitName.toUpperCase(), fontWeight: 'bold'}]);
    rRows.push([
      {
        value: `KẾT QUẢ KIỂM TRA ĐỊNH KỲ ${monthLabel.toUpperCase()} — LẦN ${r.roundNumber} (${r.session.title.toUpperCase()})`,
        fontWeight: 'bold',
      },
    ]);
    rRows.push([
      {
        value: `Ngày kiểm tra: ${formatDateVi(r.session.date)} | Địa điểm: ${r.session.location || 'Thao trường đơn vị'}`,
      },
    ]);
    rRows.push([]);

    rRows.push([
      {value: 'STT', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
      {value: 'Mã QN', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
      {value: 'Họ và tên', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
      {value: 'Quân hàm', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
      {value: 'Đơn vị', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
      {value: 'Ngày sinh', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
      ...exercises.map((ex) => ({
        value: ex.name,
        fontWeight: 'bold' as const,
        backgroundColor: '#7C1D1B',
        textColor: '#FFFFFF',
        align: 'center' as const,
      })),
      {value: 'Xếp loại chung', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    ]);

    soldiers.forEach((s, idx) => {
      const sResults = sesResults.filter((res) => res.soldierId === s.id);
      const byEx = new Map(sResults.map((res) => [res.exerciseId, res]));
      const overall = evaluateOverallSoldierGrade(s, sResults, allExercises);
      const companyName = unitMap.get(s.companyId) || '';
      const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
      const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

      rRows.push([
        {value: idx + 1, align: 'center'},
        {value: s.code, align: 'center'},
        {value: s.fullName},
        {value: s.rank},
        {value: unitLabel},
        {value: formatBirthDate(s.birthDate, s.birthYear), align: 'center'},
        ...exercises.map((ex) => {
          const res = byEx.get(ex.id);
          if (!res) return {value: '—', align: 'center' as const};
          if (res.isExempt) return {value: 'Miễn', align: 'center' as const};
          return {
            value: res.displayValue ? `${res.displayValue} (${GRADE_LABELS[res.grade]})` : '—',
            align: 'center' as const,
          };
        }),
        {value: GRADE_LABELS[overall.grade], fontWeight: 'bold', align: 'center'},
      ]);
    });

    const dateTag = formatDateVi(r.session.date).replace(/\//g, '-');
    sheets.push({
      sheet: `Lan${r.roundNumber}_${dateTag}`.slice(0, 31),
      data: rRows,
      columns: [
        {width: 6},
        {width: 11},
        {width: 24},
        {width: 15},
        {width: 28},
        {width: 13},
        ...exercises.map(() => ({width: 18})),
        {width: 16},
      ],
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
    {value: 'STT', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Mã QN', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Họ và tên', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Quân hàm', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Chức vụ', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Giới tính', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Ngày sinh', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Đơn vị', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Chiều cao (cm)', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Cân nặng (kg)', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Sức khỏe', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Kết quả đợt gần nhất', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Ghi chú y tế', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
  ];
  rows.push(headerRow);

  soldiers.forEach((s, idx) => {
    const sResults = latestResults.filter((r) => r.soldierId === s.id);
    const overall = evaluateOverallSoldierGrade(s, sResults, exercises);
    const companyName = unitMap.get(s.companyId) || '';
    const platoonName = s.platoonId ? unitMap.get(s.platoonId) : '';
    const unitLabel = platoonName ? `${companyName} - ${platoonName}` : companyName;

    rows.push([
      {value: idx + 1, align: 'center'},
      {value: s.code, align: 'center'},
      {value: s.fullName},
      {value: s.rank},
      {value: s.position || ''},
      {value: s.gender === 'nu' ? 'Nữ' : 'Nam', align: 'center'},
      {value: formatBirthDate(s.birthDate, s.birthYear), align: 'center'},
      {value: unitLabel},
      {value: s.heightCm ?? '—', align: 'center'},
      {value: s.weightKg ?? '—', align: 'center'},
      {value: HEALTH_CATEGORY_LABELS[s.healthCategory]},
      {value: GRADE_LABELS[overall.grade], fontWeight: 'bold', align: 'center'},
      {value: s.healthNote || ''},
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

