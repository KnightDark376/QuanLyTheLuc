import writeXlsxFile, {type Row} from 'write-excel-file/browser';
import {
  AGE_GROUP_LABELS,
  GRADE_LABELS,
  evaluateOverallSoldierGrade,
  getAgeGroup,
} from '../shared/scoring.ts';
import type {Exercise, Soldier, SystemSettings, TestResult, TestSession, Unit} from '../shared/types.ts';

export async function exportSessionToExcel(params: {
  settings: SystemSettings;
  session: TestSession;
  soldiers: Soldier[];
  units: Unit[];
  exercises: Exercise[];
  results: TestResult[];
}): Promise<void> {
  const {settings, session, soldiers, units, exercises, results} = params;
  const unitMap = new Map(units.map((u) => [u.id, u.name]));
  const sessionResults = results.filter((r) => r.sessionId === session.id);

  const rows: Row[] = [];

  rows.push([{value: settings.parentUnitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: settings.unitName.toUpperCase(), fontWeight: 'bold'}]);
  rows.push([{value: `BẢNG TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC — ${session.title.toUpperCase()}`, fontWeight: 'bold'}]);
  rows.push([{value: `Ngày kiểm tra: ${session.date} | Địa điểm: ${session.location || 'Thao trường đơn vị'}`}]);
  rows.push([]);

  const headerRow: Row = [
    {value: 'STT', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Mã QN', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF', align: 'center'},
    {value: 'Họ và tên', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Quân hàm', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Đơn vị', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
    {value: 'Nhóm tuổi', fontWeight: 'bold', backgroundColor: '#7C1D1B', textColor: '#FFFFFF'},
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
      {value: AGE_GROUP_LABELS[getAgeGroup(s.birthYear)]},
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
    {width: 22},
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
