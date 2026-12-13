import React, {useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Award, CalendarDays, Download, Printer, Search, Trophy, X} from 'lucide-react';
import {
  computeUnitEmulationRanking,
  generateMilitaryBriefingText,
} from '../lib/analyticsHelpers.ts';
import {exportMonthlyPeriodicReportToExcel, exportSessionToExcel} from '../lib/exportExcel.ts';
import {
  GRADE_LABELS,
  computePeriodicMonthlyOrdinals,
  evaluateOverallSoldierGrade,
  findStandard,
  formatAverageMeasurementValue,
  formatDateVi,
  formatStandardThreshold,
  getPeriodicMonthGroups,
} from '../shared/scoring.ts';
import type {BootstrapSnapshot, Exercise, GradeLevel, Soldier, Unit} from '../shared/types.ts';
import {BriefingSummaryCard} from './BriefingSummaryCard.tsx';
import {SessionComparisonPanel} from './SessionComparisonPanel.tsx';
import {UnitEmulationRankingCard} from './UnitEmulationRankingCard.tsx';

interface AnalyticsReportsViewProps {
  data: BootstrapSnapshot;
  onSelectSoldier: (soldier: Soldier) => void;
  onToast: (msg: string) => void;
}

const GRADE_STYLE: Record<GradeLevel, string> = {
  gioi: 'text-[#1F6B3B] font-semibold',
  kha: 'text-[#1D5B8C] font-semibold',
  dat: 'text-[#9A6700] font-medium',
  khong_dat: 'text-[#B91C1C] font-semibold',
  mien: 'text-[#6B4E3D]',
  chua_nhap: 'text-[#869288]',
};

const CELL_GRADE_TEXT: Record<GradeLevel, string> = {
  gioi: 'text-[#1F6B3B]',
  kha: 'text-[#1D5B8C]',
  dat: 'text-[#3A1B12]',
  khong_dat: 'text-[#B91C1C] font-semibold bg-[#FEF2F2]',
  mien: 'text-[#6B4E3D] italic',
  chua_nhap: 'text-[#869288]',
};

function groupExercisesByCategory(exercises: Exercise[]): Array<{category: string; items: Exercise[]}> {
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

type TableGradeFilter = 'all' | 'gioi' | 'kha' | 'dat' | 'khong_dat' | 'other';
type TableSortKey = 'default' | 'score_desc' | 'score_asc' | 'name_asc';

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({
  data,
  onSelectSoldier,
  onToast,
}) => {
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const allPlatoons = useMemo(() => data.units.filter((u) => u.type === 'platoon'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const standardSetMap = useMemo(
    () => new Map((data.standardSets || []).map((s) => [s.id, s.name])),
    [data.standardSets]
  );

  const periodicOrdinals = useMemo(
    () => computePeriodicMonthlyOrdinals(data.sessions),
    [data.sessions]
  );
  const periodicMonthGroups = useMemo(
    () => getPeriodicMonthGroups(data.sessions),
    [data.sessions]
  );

  const [reportMode, setReportMode] = useState<'session' | 'monthly_periodic'>('session');
  const [sessionId, setSessionId] = useState<string>(
    data.sessions.find((s) => s.status === 'active')?.id ||
      data.sessions.find((s) => s.status === 'completed')?.id ||
      data.sessions[0]?.id ||
      ''
  );
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    () => periodicMonthGroups[0]?.monthKey || ''
  );
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [platoonFilter, setPlatoonFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [tableGradeFilter, setTableGradeFilter] = useState<TableGradeFilter>('all');
  const [tableSort, setTableSort] = useState<TableSortKey>('default');
  const [includeBriefingInPrint, setIncludeBriefingInPrint] = useState<boolean>(false);
  const [exporting, setExporting] = useState(false);

  const availablePlatoons = useMemo(() => {
    const filtered =
      companyFilter === 'all'
        ? allPlatoons
        : allPlatoons.filter((p) => p.parentId === companyFilter);
    return [...filtered].sort((a, b) => {
      const pa = a.parentId ? unitMap.get(a.parentId) || '' : '';
      const pb = b.parentId ? unitMap.get(b.parentId) || '' : '';
      return pa.localeCompare(pb, 'vi') || a.name.localeCompare(b.name, 'vi');
    });
  }, [allPlatoons, companyFilter, unitMap]);

  const selectedSession = useMemo(
    () => data.sessions.find((s) => s.id === sessionId) || data.sessions[0],
    [data.sessions, sessionId]
  );

  const selectedMonthGroup = useMemo(() => {
    if (periodicMonthGroups.length === 0) return null;
    return (
      periodicMonthGroups.find((g) => g.monthKey === selectedMonthKey) || periodicMonthGroups[0]
    );
  }, [periodicMonthGroups, selectedMonthKey]);

  const activeReferenceSessionId = useMemo(() => {
    if (reportMode === 'monthly_periodic') {
      return selectedMonthGroup?.rounds[selectedMonthGroup.rounds.length - 1]?.session.id || null;
    }
    return selectedSession?.id || null;
  }, [reportMode, selectedMonthGroup, selectedSession]);

  const reportSoldiers = useMemo(
    () =>
      data.soldiers.filter((s) => {
        if (companyFilter !== 'all' && s.companyId !== companyFilter) return false;
        if (platoonFilter !== 'all' && s.platoonId !== platoonFilter) return false;
        return true;
      }),
    [data.soldiers, companyFilter, platoonFilter]
  );

  const reportSoldierIds = useMemo(
    () => new Set(reportSoldiers.map((s) => s.id)),
    [reportSoldiers]
  );

  const activeScopeLabel = useMemo(() => {
    if (platoonFilter !== 'all') {
      const pName = unitMap.get(platoonFilter) || 'Trung đội';
      const pObj = allPlatoons.find((p) => p.id === platoonFilter);
      const cName = pObj?.parentId ? unitMap.get(pObj.parentId) : null;
      return cName ? `${cName} — ${pName}` : pName;
    }
    if (companyFilter !== 'all') {
      return unitMap.get(companyFilter) || 'Đại đội';
    }
    return 'Toàn đơn vị';
  }, [allPlatoons, companyFilter, platoonFilter, unitMap]);

  const handleSelectUnitFromRanking = (unit: Unit) => {
    if (unit.type === 'company') {
      if (companyFilter === unit.id && platoonFilter === 'all') {
        setCompanyFilter('all');
        onToast('Đã bỏ lọc — hiển thị lại Toàn đơn vị');
      } else {
        setCompanyFilter(unit.id);
        setPlatoonFilter('all');
        onToast(`Đã lọc báo cáo theo ${unit.name}`);
      }
    } else {
      if (platoonFilter === unit.id) {
        setPlatoonFilter('all');
        onToast('Đã bỏ lọc Trung đội');
      } else {
        if (unit.parentId) setCompanyFilter(unit.parentId);
        setPlatoonFilter(unit.id);
        const parentName = unit.parentId ? unitMap.get(unit.parentId) : '';
        onToast(`Đã lọc báo cáo theo ${parentName ? `${parentName} / ` : ''}${unit.name}`);
      }
    }
  };

  // Ordered categories across all exercises
  const exerciseCategories = useMemo(() => {
    const list: Array<{name: string; count: number}> = [];
    const map = new Map<string, number>();
    for (const ex of data.exercises) {
      const cat = ex.category || 'Nội dung khác';
      if (map.has(cat)) {
        list[map.get(cat)!].count += 1;
      } else {
        map.set(cat, list.length);
        list.push({name: cat, count: 1});
      }
    }
    return list;
  }, [data.exercises]);

  // All exercises included in the active report (all 12+ exercises, or filtered by category on screen)
  const activeAllExercises = data.exercises;
  const visibleExercises = useMemo(() => {
    if (categoryFilter === 'all') return activeAllExercises;
    return activeAllExercises.filter((ex) => (ex.category || 'Nội dung khác') === categoryFilter);
  }, [activeAllExercises, categoryFilter]);

  const visibleCategoryGroups = useMemo(
    () => groupExercisesByCategory(visibleExercises),
    [visibleExercises]
  );

  const selectedSessionStandardName = selectedSession
    ? standardSetMap.get(selectedSession.standardSetId) || 'Tiêu chuẩn mặc định'
    : '';

  // Chronological trend chart across all scored sessions
  const trendData = useMemo(() => {
    const sorted = [...data.sessions].sort((a, b) => a.date.localeCompare(b.date));
    return sorted
      .map((ses) => {
        const sesRes = data.results.filter((r) => r.sessionId === ses.id);
        let tested = 0;
        let passed = 0;
        let good = 0;
        for (const s of reportSoldiers) {
          const ev = evaluateOverallSoldierGrade(
            s,
            sesRes.filter((r) => r.soldierId === s.id),
            data.exercises
          );
          if (['gioi', 'kha', 'dat', 'khong_dat'].includes(ev.grade)) {
            tested++;
            if (ev.grade !== 'khong_dat') passed++;
            if (ev.grade === 'gioi' || ev.grade === 'kha') good++;
          }
        }
        const pInfo = periodicOrdinals.get(ses.id);
        return {
          name: pInfo
            ? `${ses.date.slice(5, 7)}/${ses.date.slice(2, 4)} (L${pInfo.roundNumber})`
            : formatDateVi(ses.date),
          title: ses.title,
          dateVi: formatDateVi(ses.date),
          standardSetName: standardSetMap.get(ses.standardSetId) || 'Tiêu chuẩn mặc định',
          tested,
          'Tỷ lệ Đạt (%)': tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0,
          'Khá – Giỏi (%)': tested > 0 ? Math.round((good / tested) * 1000) / 10 : 0,
        };
      })
      .filter((d) => d.tested > 0);
  }, [data.exercises, data.results, data.sessions, periodicOrdinals, reportSoldiers, standardSetMap]);

  // Single-session report rows
  const sessionRows = useMemo(() => {
    if (!selectedSession) return [];
    const sesRes = data.results.filter((r) => r.sessionId === selectedSession.id);
    return reportSoldiers.map((soldier) => {
      const sRes = sesRes.filter((r) => r.soldierId === soldier.id);
      const byEx = new Map(sRes.map((r) => [r.exerciseId, r]));
      const overall = evaluateOverallSoldierGrade(soldier, sRes, data.exercises);
      const gioiCount = sRes.filter((r) => !r.isExempt && r.grade === 'gioi').length;
      const scoredCount = sRes.filter(
        (r) => !r.isExempt && r.grade !== 'chua_nhap' && r.grade !== 'mien'
      ).length;
      const run100 = byEx.get('ex_100m')?.rawValue ?? 99;
      const run3000 = byEx.get('ex_3000m')?.rawValue ?? 9999;
      const xadon = byEx.get('ex_xadon')?.rawValue ?? 0;
      const rankIndex =
        overall.avgScore * 1000 + gioiCount * 25 + xadon * 1.5 - run100 - run3000 / 120;
      return {soldier, byEx, overall, gioiCount, scoredCount, rankIndex};
    });
  }, [data.exercises, data.results, reportSoldiers, selectedSession]);

  // Monthly periodic multi-round rows
  const monthlyRows = useMemo(() => {
    if (!selectedMonthGroup) return [];
    return reportSoldiers.map((soldier) => {
      const perRound = selectedMonthGroup.rounds.map((r) => {
        const sRes = data.results.filter(
          (res) => res.sessionId === r.session.id && res.soldierId === soldier.id
        );
        const byEx = new Map(sRes.map((res) => [res.exerciseId, res]));
        const overall = evaluateOverallSoldierGrade(soldier, sRes, data.exercises);
        const gioiCount = sRes.filter((res) => !res.isExempt && res.grade === 'gioi').length;
        const scoredCount = sRes.filter(
          (res) => !res.isExempt && res.grade !== 'chua_nhap' && res.grade !== 'mien'
        ).length;
        return {
          round: r,
          byEx,
          overall,
          gioiCount,
          scoredCount,
        };
      });

      const lastGradedRound = [...perRound]
        .reverse()
        .find((p) => p.overall.grade !== 'chua_nhap');
      const latestGraded: GradeLevel = lastGradedRound
        ? lastGradedRound.overall.grade
        : 'chua_nhap';
      const latestAvg = lastGradedRound ? lastGradedRound.overall.avgScore : 0;
      const latestGioiCount = lastGradedRound ? lastGradedRound.gioiCount : 0;
      const latestScoredCount = lastGradedRound ? lastGradedRound.scoredCount : 0;

      const lastRound = lastGradedRound || perRound[perRound.length - 1];
      const run100 = lastRound?.byEx.get('ex_100m')?.rawValue ?? 99;
      const run3000 = lastRound?.byEx.get('ex_3000m')?.rawValue ?? 9999;
      const xadon = lastRound?.byEx.get('ex_xadon')?.rawValue ?? 0;
      const rankIndex =
        latestAvg * 1000 + latestGioiCount * 25 + xadon * 1.5 - run100 - run3000 / 120;

      return {
        soldier,
        perRound,
        latestGraded,
        latestAvg,
        latestGioiCount,
        latestScoredCount,
        rankIndex,
      };
    });
  }, [data.exercises, data.results, reportSoldiers, selectedMonthGroup]);

  // KPI summary for the currently active report mode
  const kpiSummary = useMemo(() => {
    const grades: GradeLevel[] =
      reportMode === 'monthly_periodic'
        ? monthlyRows.map((r) => r.latestGraded)
        : sessionRows.map((r) => r.overall.grade);

    let gioi = 0;
    let kha = 0;
    let dat = 0;
    let khongDat = 0;
    let mien = 0;
    let chuaNhap = 0;

    for (const g of grades) {
      if (g === 'gioi') gioi++;
      else if (g === 'kha') kha++;
      else if (g === 'dat') dat++;
      else if (g === 'khong_dat') khongDat++;
      else if (g === 'mien') mien++;
      else chuaNhap++;
    }

    const tested = gioi + kha + dat + khongDat;
    const passed = gioi + kha + dat;
    const passRate = tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0;
    const goodRate = tested > 0 ? Math.round(((gioi + kha) / tested) * 1000) / 10 : 0;
    const gioiRate = tested > 0 ? Math.round((gioi / tested) * 1000) / 10 : 0;
    const khaRate = tested > 0 ? Math.round((kha / tested) * 1000) / 10 : 0;

    return {
      total: reportSoldiers.length,
      tested,
      passed,
      passRate,
      goodRate,
      gioi,
      gioiRate,
      kha,
      khaRate,
      dat,
      khongDat,
      mien,
      chuaNhap,
    };
  }, [monthlyRows, reportMode, reportSoldiers.length, sessionRows]);

  // Per-exercise breakdown (pass rate, gioi rate, unit average, thresholds) across all 12 exercises
  const exerciseBreakdown = useMemo(() => {
    // Reference session for active mode (in monthly mode, analyze the latest round in that month)
    const refSession =
      reportMode === 'monthly_periodic'
        ? selectedMonthGroup?.rounds[selectedMonthGroup.rounds.length - 1]?.session || null
        : selectedSession || null;

    if (!refSession) return {refSession: null, items: []};

    const sesResults = data.results.filter(
      (r) => r.sessionId === refSession.id && reportSoldierIds.has(r.soldierId)
    );

    const items = data.exercises.map((ex) => {
      const exRes = sesResults.filter(
        (r) => r.exerciseId === ex.id && !r.isExempt && r.rawValue !== null
      );
      const tested = exRes.length;
      const gioi = exRes.filter((r) => r.grade === 'gioi').length;
      const kha = exRes.filter((r) => r.grade === 'kha').length;
      const dat = exRes.filter((r) => r.grade === 'dat').length;
      const khongDat = exRes.filter((r) => r.grade === 'khong_dat').length;
      const passed = gioi + kha + dat;

      const avgRaw =
        tested > 0 ? exRes.reduce((acc, r) => acc + (r.rawValue ?? 0), 0) / tested : null;
      const std = findStandard(data.standards, ex.id, refSession.standardSetId);

      // Compact short name for X-axis of bar chart
      const shortName = ex.name
        .replace('Chạy vũ trang 3000m', 'VT 3000m')
        .replace('Chạy 3000m', '3000m')
        .replace('Chạy 100m', '100m')
        .replace('Chạy 50mx2', '50mx2')
        .replace('Co tay xà đơn', 'Xà đơn')
        .replace('Chống tay xà kép', 'Xà kép')
        .replace('Nâng tạ 25kg', 'Tạ 25kg')
        .replace('Bật 3 bước chụm chân', 'Bật 3 bước')
        .replace('Vượt v/c 100m+100m', 'VC 100+100')
        .replace('Vượt v/c K91', 'VC K91')
        .replace('Bơi tự do/3 phút', 'Bơi 3p');

      return {
        exercise: ex,
        shortName,
        tested,
        passed,
        gioi,
        kha,
        dat,
        khongDat,
        passRate: tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0,
        gioiRate: tested > 0 ? Math.round((gioi / tested) * 1000) / 10 : 0,
        avgDisplay: formatAverageMeasurementValue(avgRaw, ex.unit),
        gioiThresholdDisplay: std ? formatStandardThreshold(std.gioiThreshold, ex.unit) : '—',
        khaThresholdDisplay: std ? formatStandardThreshold(std.khaThreshold, ex.unit) : '—',
        datThresholdDisplay: std ? formatStandardThreshold(std.datThreshold, ex.unit) : '—',
      };
    });

    return {refSession, items};
  }, [data.exercises, data.results, data.standards, reportMode, reportSoldierIds, selectedMonthGroup, selectedSession]);

  // Leaderboard across ALL scored exercises
  const leaderboard = useMemo(() => {
    if (reportMode === 'monthly_periodic') {
      return [...monthlyRows]
        .filter((r) => r.latestGraded === 'gioi' || r.latestGraded === 'kha')
        .sort((a, b) => b.rankIndex - a.rankIndex)
        .slice(0, 8)
        .map((r) => ({
          soldier: r.soldier,
          grade: r.latestGraded,
          avgScore: r.latestAvg,
          gioiCount: r.latestGioiCount,
          scoredCount: r.latestScoredCount,
        }));
    }
    return [...sessionRows]
      .filter((r) => r.overall.grade === 'gioi' || r.overall.grade === 'kha')
      .sort((a, b) => b.rankIndex - a.rankIndex)
      .slice(0, 8)
      .map((r) => ({
        soldier: r.soldier,
        grade: r.overall.grade,
        avgScore: r.overall.avgScore,
        gioiCount: r.gioiCount,
        scoredCount: r.scoredCount,
      }));
  }, [monthlyRows, reportMode, sessionRows]);

  // Unit ranking & Auto-generated Military Briefing Summary
  const briefingUnitRanking = useMemo(
    () =>
      computeUnitEmulationRanking({
        units: data.units,
        soldiers: data.soldiers,
        exercises: data.exercises,
        results: data.results,
        targetSessionId: activeReferenceSessionId,
        level: companyFilter === 'all' ? 'company' : 'platoon',
        companyFilterId: companyFilter,
      }),
    [activeReferenceSessionId, companyFilter, data.exercises, data.results, data.soldiers, data.units]
  );

  const briefingSummaryText = useMemo(() => {
    const failedSoldiers =
      reportMode === 'monthly_periodic'
        ? monthlyRows
            .filter((r) => r.latestGraded === 'khong_dat')
            .map((r) => ({
              fullName: r.soldier.fullName,
              rank: r.soldier.rank,
              unitName:
                (unitMap.get(r.soldier.companyId) || '') +
                (r.soldier.platoonId ? ` / ${unitMap.get(r.soldier.platoonId)}` : ''),
            }))
        : sessionRows
            .filter((r) => r.overall.grade === 'khong_dat')
            .map((r) => ({
              fullName: r.soldier.fullName,
              rank: r.soldier.rank,
              unitName:
                (unitMap.get(r.soldier.companyId) || '') +
                (r.soldier.platoonId ? ` / ${unitMap.get(r.soldier.platoonId)}` : ''),
            }));

    const periodTitle =
      reportMode === 'monthly_periodic' && selectedMonthGroup
        ? `Kiểm tra định kỳ ${selectedMonthGroup.monthLabel} (${selectedMonthGroup.rounds.length} lần)`
        : selectedSession?.title || 'Chưa chọn đợt';

    const dateLabel =
      reportMode === 'monthly_periodic' && selectedMonthGroup
        ? selectedMonthGroup.rounds.map((r) => r.dateVi).join(', ')
        : selectedSession
          ? formatDateVi(selectedSession.date)
          : '—';

    return generateMilitaryBriefingText({
      settings: data.settings,
      periodTitle,
      dateLabel,
      standardSetName:
        reportMode === 'monthly_periodic' && selectedMonthGroup
          ? standardSetMap.get(
              selectedMonthGroup.rounds[selectedMonthGroup.rounds.length - 1]?.session
                .standardSetId || ''
            ) || 'Tiêu chuẩn mặc định'
          : selectedSessionStandardName,
      scopeLabel: activeScopeLabel,
      kpi: kpiSummary,
      unitRanking: briefingUnitRanking,
      exerciseItems: exerciseBreakdown.items,
      failedSoldiers,
    });
  }, [
    activeScopeLabel,
    briefingUnitRanking,
    data.settings,
    exerciseBreakdown.items,
    kpiSummary,
    monthlyRows,
    reportMode,
    selectedMonthGroup,
    selectedSession,
    selectedSessionStandardName,
    sessionRows,
    standardSetMap,
    unitMap,
  ]);

  // Filtered & sorted rows for the Detailed Report Table
  const matchesGradeFilter = (grade: GradeLevel, filter: TableGradeFilter): boolean => {
    if (filter === 'all') return true;
    if (filter === 'other') return grade === 'mien' || grade === 'chua_nhap';
    return grade === filter;
  };

  const normalizedSearch = tableSearch.trim().toLowerCase();

  const filteredSessionRows = useMemo(() => {
    const list = sessionRows.filter((row) => {
      if (!matchesGradeFilter(row.overall.grade, tableGradeFilter)) return false;
      if (normalizedSearch) {
        const hay = `${row.soldier.fullName} ${row.soldier.code} ${row.soldier.rank} ${row.soldier.position}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
    if (tableSort === 'score_desc') {
      return [...list].sort((a, b) => b.overall.avgScore - a.overall.avgScore || b.gioiCount - a.gioiCount);
    }
    if (tableSort === 'score_asc') {
      return [...list].sort((a, b) => a.overall.avgScore - b.overall.avgScore);
    }
    if (tableSort === 'name_asc') {
      return [...list].sort((a, b) => a.soldier.fullName.localeCompare(b.soldier.fullName, 'vi'));
    }
    return list;
  }, [normalizedSearch, sessionRows, tableGradeFilter, tableSort]);

  const filteredMonthlyRows = useMemo(() => {
    const list = monthlyRows.filter((row) => {
      if (!matchesGradeFilter(row.latestGraded, tableGradeFilter)) return false;
      if (normalizedSearch) {
        const hay = `${row.soldier.fullName} ${row.soldier.code} ${row.soldier.rank} ${row.soldier.position}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
    if (tableSort === 'score_desc') {
      return [...list].sort((a, b) => b.latestAvg - a.latestAvg || b.latestGioiCount - a.latestGioiCount);
    }
    if (tableSort === 'score_asc') {
      return [...list].sort((a, b) => a.latestAvg - b.latestAvg);
    }
    if (tableSort === 'name_asc') {
      return [...list].sort((a, b) => a.soldier.fullName.localeCompare(b.soldier.fullName, 'vi'));
    }
    return list;
  }, [monthlyRows, normalizedSearch, tableGradeFilter, tableSort]);

  const hasActiveTableFilters =
    tableSearch.trim().length > 0 || tableGradeFilter !== 'all' || tableSort !== 'default';

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      if (reportMode === 'monthly_periodic') {
        if (!selectedMonthGroup) {
          onToast('Chưa có đợt kiểm tra định kỳ nào trong tháng để xuất.');
          return;
        }
        await exportMonthlyPeriodicReportToExcel({
          settings: data.settings,
          monthKey: selectedMonthGroup.monthKey,
          monthLabel: selectedMonthGroup.monthLabel,
          rounds: selectedMonthGroup.rounds.map((r) => ({
            session: r.session,
            roundNumber: r.roundNumber,
            standardSetName:
              standardSetMap.get(r.session.standardSetId) || 'Tiêu chuẩn mặc định',
          })),
          soldiers: reportSoldiers,
          units: data.units,
          exercises: activeAllExercises,
          allExercises: data.exercises,
          results: data.results,
        });
        onToast(
          `Đã xuất Excel báo cáo định kỳ ${selectedMonthGroup.monthLabel} (${selectedMonthGroup.rounds.length} lần kiểm tra, đủ ${activeAllExercises.length} nội dung)`
        );
      } else {
        if (!selectedSession) return;
        const pInfo = periodicOrdinals.get(selectedSession.id);
        await exportSessionToExcel({
          settings: data.settings,
          session: selectedSession,
          soldiers: reportSoldiers,
          units: data.units,
          exercises: activeAllExercises,
          allExercises: data.exercises,
          results: data.results,
          roundLabel: pInfo?.fullLabel,
          standardSetName: selectedSessionStandardName,
        });
        onToast(`Đã xuất tệp Excel (.xlsx) đầy đủ ${activeAllExercises.length} nội dung thành công`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Xuất Excel thất bại');
    } finally {
      setExporting(false);
    }
  };

  const canExportOrPrint =
    reportMode === 'monthly_periodic' ? Boolean(selectedMonthGroup) : Boolean(selectedSession);

  return (
    <div className="space-y-6">
      {/* Controls Bar (hidden when printing) */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#3A1B12]">
            Phân tích tiến bộ, Xếp hạng & Xuất báo cáo
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Phân tích đủ {data.exercises.length} nội dung theo 5 nhóm tiêu chuẩn, xếp hạng toàn diện và xuất báo cáo Excel
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Report Mode Switcher */}
          <select
            value={reportMode}
            onChange={(e) => setReportMode(e.target.value as 'session' | 'monthly_periodic')}
            className="px-3 py-1.5 text-sm font-medium bg-[#FBF6E8] text-[#3A1B12] border border-[#C9B37E] rounded focus:outline-none focus:border-[#7C1D1B]"
          >
            <option value="session">Báo cáo theo từng đợt</option>
            <option value="monthly_periodic">Báo cáo định kỳ theo tháng</option>
          </select>

          {reportMode === 'monthly_periodic' ? (
            <select
              value={selectedMonthGroup?.monthKey || ''}
              onChange={(e) => setSelectedMonthKey(e.target.value)}
              disabled={periodicMonthGroups.length === 0}
              className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              {periodicMonthGroups.length === 0 ? (
                <option value="">Chưa có đợt định kỳ nào</option>
              ) : (
                periodicMonthGroups.map((g) => (
                  <option key={g.monthKey} value={g.monthKey}>
                    {g.monthLabel} — {g.rounds.length} lần kiểm tra
                  </option>
                ))
              )}
            </select>
          ) : (
            <select
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              {data.sessions.map((s) => {
                const pInfo = periodicOrdinals.get(s.id);
                return (
                  <option key={s.id} value={s.id}>
                    {s.title} ({pInfo ? `${pInfo.shortLabel} ${pInfo.monthLabel} · ` : ''}
                    {formatDateVi(s.date)})
                  </option>
                );
              })}
            </select>
          )}

          <select
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              setPlatoonFilter('all');
            }}
            className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
          >
            <option value="all">Toàn đơn vị</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {availablePlatoons.length > 0 && (
            <select
              value={platoonFilter}
              onChange={(e) => setPlatoonFilter(e.target.value)}
              className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              <option value="all">Tất cả Trung đội</option>
              {availablePlatoons.map((p) => {
                const parentName =
                  companyFilter === 'all' && p.parentId ? unitMap.get(p.parentId) : null;
                return (
                  <option key={p.id} value={p.id}>
                    {parentName ? `${parentName} / ${p.name}` : p.name}
                  </option>
                );
              })}
            </select>
          )}

          <button
            onClick={handleExportExcel}
            disabled={!canExportOrPrint || exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-50 text-white text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>

          <button
            onClick={() => window.print()}
            disabled={!canExportOrPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] disabled:opacity-50 text-[#3A1B12] text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            In biên bản
          </button>
        </div>
      </div>

      {/* Active Report Context Strip (Applied Standard Set / Monthly Rounds) */}
      <div className="no-print bg-[#FBF6E8] border border-[#C9B37E] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {reportMode === 'monthly_periodic' ? (
          <div className="flex items-start gap-2.5">
            <CalendarDays className="w-4 h-4 text-[#7C1D1B] mt-0.5 shrink-0" />
            <div>
              {selectedMonthGroup ? (
                <>
                  <p className="text-xs font-bold text-[#7C1D1B]">
                    Báo cáo định kỳ {selectedMonthGroup.monthLabel} — Tổng hợp {selectedMonthGroup.rounds.length} lần kiểm tra
                  </p>
                  <p className="text-xs text-[#4A2F24] mt-0.5">
                    {selectedMonthGroup.rounds
                      .map((r) => {
                        const stdName = standardSetMap.get(r.session.standardSetId) || 'Tiêu chuẩn mặc định';
                        return `${r.shortLabel} (${r.dateVi} · ${stdName})`;
                      })
                      .join(' | ')}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#6B4E3D]">
                  Chưa có đợt kiểm tra loại &quot;Định kỳ hàng tháng&quot; nào. Hãy tạo đợt kiểm tra định kỳ trong tab Lịch kiểm tra.
                </p>
              )}
            </div>
          </div>
        ) : (
          selectedSession && (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="flex items-center gap-2 text-xs text-[#4A2F24]">
                <Award className="w-4 h-4 text-[#7C1D1B] shrink-0" />
                <span>
                  Bộ tiêu chuẩn áp dụng:{' '}
                  <strong className="text-[#7C1D1B]">{selectedSessionStandardName}</strong>
                </span>
              </div>
              <span className="text-xs text-[#6B4E3D]">
                Ngày kiểm tra: <strong className="font-mono text-[#3A1B12]">{formatDateVi(selectedSession.date)}</strong>
                {selectedSession.location ? ` · ${selectedSession.location}` : ''}
              </span>
            </div>
          )
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-[#DDD0B1] rounded-lg px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B4E3D]">Quân số kiểm tra</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-bold text-[#3A1B12]">
            {kpiSummary.tested}
            <span className="text-xs font-normal text-[#6B4E3D]"> / {kpiSummary.total}</span>
          </p>
          <p className="text-[11px] text-[#856A56] mt-0.5">
            {kpiSummary.mien > 0 ? `${kpiSummary.mien} miễn kiểm tra` : 'Không có trường hợp miễn'}
            {kpiSummary.chuaNhap > 0 ? ` · ${kpiSummary.chuaNhap} chưa nhập` : ''}
          </p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B4E3D]">Tỷ lệ Đạt yêu cầu</p>
          <p
            className={`mt-1 font-mono tabular-nums text-xl font-bold ${
              kpiSummary.tested === 0
                ? 'text-[#6B4E3D]'
                : kpiSummary.passRate >= data.settings.passRateTarget
                  ? 'text-[#1F6B3B]'
                  : 'text-[#B91C1C]'
            }`}
          >
            {kpiSummary.passRate}%
          </p>
          <p className="text-[11px] text-[#856A56] mt-0.5">
            {kpiSummary.passed}/{kpiSummary.tested} đạt · Chỉ tiêu ≥ {data.settings.passRateTarget}%
          </p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B4E3D]">Xếp loại Giỏi</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-bold text-[#1F6B3B]">
            {kpiSummary.gioi}
            <span className="text-xs font-medium ml-1.5">({kpiSummary.gioiRate}%)</span>
          </p>
          <p className="text-[11px] text-[#856A56] mt-0.5">Khá – Giỏi: {kpiSummary.goodRate}%</p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B4E3D]">Xếp loại Khá & Đạt</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-bold text-[#1D5B8C]">
            {kpiSummary.kha}
            <span className="text-xs font-normal text-[#6B4E3D]"> Khá · </span>
            <span className="text-[#9A6700]">{kpiSummary.dat}</span>
            <span className="text-xs font-normal text-[#6B4E3D]"> Đạt</span>
          </p>
          <p className="text-[11px] text-[#856A56] mt-0.5">Khá chiếm {kpiSummary.khaRate}%</p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg px-4 py-3 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-medium text-[#6B4E3D]">Chưa đạt yêu cầu</p>
          <p
            className={`mt-1 font-mono tabular-nums text-xl font-bold ${
              kpiSummary.khongDat > 0 ? 'text-[#B91C1C]' : 'text-[#1F6B3B]'
            }`}
          >
            {kpiSummary.khongDat}
          </p>
          <p className="text-[11px] text-[#856A56] mt-0.5">
            {kpiSummary.khongDat > 0 ? 'Cần rèn luyện bổ trợ' : '100% quân số kiểm tra đạt'}
          </p>
        </div>
      </div>

      {/* Auto-Generated Military Briefing Summary */}
      {canExportOrPrint && (
        <BriefingSummaryCard
          summaryText={briefingSummaryText}
          includeInPrint={includeBriefingInPrint}
          onToggleIncludeInPrint={setIncludeBriefingInPrint}
          onToast={onToast}
        />
      )}

      {/* Company & Platoon Emulation Ranking */}
      <UnitEmulationRankingCard
        data={data}
        targetSessionId={activeReferenceSessionId}
        companyFilterId={companyFilter}
        platoonFilterId={platoonFilter}
        onSelectUnitFilter={handleSelectUnitFromRanking}
      />

      {/* 2-Session Comparison & Top Improved / Declined */}
      <SessionComparisonPanel
        data={data}
        reportSoldiers={reportSoldiers}
        activeSessionId={activeReferenceSessionId}
        scopeLabel={activeScopeLabel}
        onSelectSoldier={onSelectSoldier}
      />

      {/* Row 1: Trend Chart + Top Performers Leaderboard */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DDD0B1] rounded-lg p-6">
          <h3 className="font-display text-base font-bold text-[#3A1B12]">
            Xu hướng tiến bộ qua các đợt kiểm tra
          </h3>
          <p className="text-xs text-[#6B4E3D] mb-4">
            Biến động Tỷ lệ Đạt yêu cầu và Tỷ lệ Khá – Giỏi (%) tính trên toàn bộ nội dung kiểm tra
          </p>
          {trendData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[#6B4E3D]">
              Chưa đủ dữ liệu điểm qua các đợt kiểm tra để vẽ biểu đồ xu hướng.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{top: 8, right: 20, left: -10, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="name" tick={{fontSize: 11, fill: 'var(--chart-axis-muted)'}} />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    unit="%"
                    tick={{fontSize: 12, fill: 'var(--chart-axis-muted)'}}
                  />
                  <Tooltip
                    contentStyle={{fontSize: '12px', borderRadius: '6px', borderColor: '#DDD0B1'}}
                    labelFormatter={(_label, payload) => {
                      const pt = payload?.[0]?.payload as
                        | {title?: string; dateVi?: string; standardSetName?: string}
                        | undefined;
                      if (!pt) return String(_label);
                      return `${pt.title} (${pt.dateVi}) · ${pt.standardSetName}`;
                    }}
                  />
                  <Legend wrapperStyle={{fontSize: '12px'}} />
                  <Line
                    type="linear"
                    dataKey="Tỷ lệ Đạt (%)"
                    stroke="var(--chart-crimson)"
                    strokeWidth={2.5}
                    dot={{r: 4}}
                    isAnimationActive={false}
                  />
                  <Line
                    type="linear"
                    dataKey="Khá – Giỏi (%)"
                    stroke="var(--chart-dat)"
                    strokeWidth={2}
                    dot={{r: 4}}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Performers Leaderboard */}
        <div className="lg:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                {reportMode === 'monthly_periodic' && selectedMonthGroup
                  ? `Quân nhân tiêu biểu ${selectedMonthGroup.monthLabel}`
                  : 'Quân nhân tiêu biểu đợt này'}
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                Xếp hạng theo điểm trung bình và số môn đạt Giỏi trên toàn bộ nội dung
              </p>
            </div>
            <Trophy className="w-4 h-4 text-[#A87412]" />
          </div>

          {leaderboard.length === 0 ? (
            <p className="text-sm text-[#6B4E3D] py-10 text-center">
              Chưa có quân nhân đạt xếp loại Khá/Giỏi trong kỳ báo cáo này.
            </p>
          ) : (
            <div className="divide-y divide-[#EDE4CE]">
              {leaderboard.map((row, idx) => (
                <button
                  key={row.soldier.id}
                  type="button"
                  onClick={() => onSelectSoldier(row.soldier)}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:bg-[#FBF7EC] rounded px-1 -mx-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#6B4E3D] w-5 text-right">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#3A1B12] truncate hover:underline">
                        {row.soldier.rank} {row.soldier.fullName}
                      </p>
                      <p className="text-xs text-[#6B4E3D] truncate">
                        {unitMap.get(row.soldier.companyId)} · ĐTB:{' '}
                        <span className="font-mono font-semibold text-[#3A1B12]">
                          {row.avgScore.toFixed(2).replace('.', ',')}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono text-[#1F6B3B] font-medium">
                          {row.gioiCount}/{row.scoredCount} môn Giỏi
                        </span>
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs whitespace-nowrap ${GRADE_STYLE[row.grade]}`}>
                    {GRADE_LABELS[row.grade]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Per-Exercise Breakdown Chart & Unit Averages vs Standards */}
      {exerciseBreakdown.refSession && exerciseBreakdown.items.some((x) => x.tested > 0) && (
        <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 bg-white border border-[#DDD0B1] rounded-lg p-6">
            <div className="mb-4">
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                Tỷ lệ Đạt & Tỷ lệ Giỏi theo từng nội dung kiểm tra
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                Số liệu đợt: {exerciseBreakdown.refSession.title} ({formatDateVi(exerciseBreakdown.refSession.date)})
              </p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={exerciseBreakdown.items}
                  margin={{top: 8, right: 12, left: -12, bottom: 28}}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    tick={{fontSize: 10, fill: 'var(--chart-axis-muted)'}}
                    interval={0}
                    angle={-24}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    unit="%"
                    tick={{fontSize: 11, fill: 'var(--chart-axis-muted)'}}
                  />
                  <Tooltip
                    contentStyle={{fontSize: '12px', borderRadius: '6px', borderColor: '#DDD0B1'}}
                    formatter={(value, name) => [`${value}%`, String(name)]}
                    labelFormatter={(_label, payload) => {
                      const item = payload?.[0]?.payload as
                        | {exercise?: Exercise; avgDisplay?: string; passed?: number; tested?: number}
                        | undefined;
                      if (!item?.exercise) return String(_label);
                      return `${item.exercise.name} (${item.exercise.category}) · TB: ${item.avgDisplay} · Đạt ${item.passed}/${item.tested}`;
                    }}
                  />
                  <Legend wrapperStyle={{fontSize: '12px'}} verticalAlign="top" height={28} />
                  <Bar
                    dataKey="passRate"
                    name="Tỷ lệ Đạt (%)"
                    fill="var(--chart-crimson)"
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="gioiRate"
                    name="Tỷ lệ Giỏi (%)"
                    fill="var(--chart-gioi)"
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="xl:col-span-5 bg-white border border-[#DDD0B1] rounded-lg overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#EDE4CE]">
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                Trung bình đơn vị theo 12 nội dung
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                Đối chiếu thành tích TB với mốc G / K / Đ của bộ tiêu chuẩn áp dụng
              </p>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#F4ECD8] border-b border-[#DDD0B1] text-[11px] font-semibold text-[#6B4E3D]">
                  <tr>
                    <th className="py-2 px-3">Nội dung</th>
                    <th className="py-2 px-2.5 text-right whitespace-nowrap">TB đơn vị</th>
                    <th className="py-2 px-2.5 text-center whitespace-nowrap">G / K / Đ</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Đạt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE]">
                  {exerciseBreakdown.items.map((item) => (
                    <tr key={item.exercise.id} className="hover:bg-[#FBF7EC]">
                      <td className="py-2 px-3">
                        <div className="font-medium text-[#3A1B12]">{item.exercise.name}</div>
                        <div className="text-[10px] text-[#856A56]">{item.exercise.category}</div>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-semibold text-[#3A1B12] whitespace-nowrap">
                        {item.avgDisplay}
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono text-[11px] whitespace-nowrap">
                        <span className="text-[#1F6B3B]">{item.gioiThresholdDisplay}</span>
                        <span className="text-[#B8A689] mx-0.5">/</span>
                        <span className="text-[#1D5B8C]">{item.khaThresholdDisplay}</span>
                        <span className="text-[#B8A689] mx-0.5">/</span>
                        <span className="text-[#9A6700]">{item.datThresholdDisplay}</span>
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                          item.tested === 0
                            ? 'text-[#869288]'
                            : item.passRate < data.settings.passRateTarget
                              ? 'text-[#B91C1C]'
                              : 'text-[#1F6B3B]'
                        }`}
                      >
                        {item.tested > 0 ? `${item.passRate}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Official Military Print Header (Visible only in @media print) */}
      {canExportOrPrint && (
        <div className="print-only mb-4">
          <div className="flex justify-between items-start text-center mb-4">
            <div className="w-1/2">
              <div className="font-bold uppercase text-xs">{data.settings.parentUnitName}</div>
              <div className="font-bold uppercase text-sm underline">{data.settings.unitName}</div>
            </div>
            <div className="w-1/2">
              <div className="font-bold uppercase text-xs">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
              <div className="font-semibold text-xs underline">Độc lập - Tự do - Hạnh phúc</div>
            </div>
          </div>
          <div className="text-center my-4">
            {reportMode === 'monthly_periodic' && selectedMonthGroup ? (
              <>
                <h1 className="font-bold uppercase text-base">
                  BIÊN BẢN TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC ĐỊNH KỲ {selectedMonthGroup.monthLabel.toUpperCase()}
                </h1>
                <p className="text-xs mt-1">
                  Gồm {selectedMonthGroup.rounds.length} lần kiểm tra định kỳ trong tháng:{' '}
                  {selectedMonthGroup.rounds
                    .map((r) => `${r.shortLabel} (${r.dateVi})`)
                    .join(', ')}
                </p>
              </>
            ) : (
              selectedSession && (
                <>
                  <h1 className="font-bold uppercase text-base">
                    BIÊN BẢN TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC QUÂN NHÂN
                  </h1>
                  <p className="text-xs mt-1">
                    Đợt kiểm tra: {selectedSession.title}
                    {periodicOrdinals.get(selectedSession.id)
                      ? ` (${periodicOrdinals.get(selectedSession.id)?.fullLabel})`
                      : ''}{' '}
                    — Ngày {formatDateVi(selectedSession.date)} — Bộ tiêu chuẩn:{' '}
                    {selectedSessionStandardName}
                  </p>
                </>
              )
            )}
          </div>
          {includeBriefingInPrint && (
            <div className="mt-3 p-3 border border-black/40 text-left text-[10pt] leading-relaxed whitespace-pre-wrap">
              {briefingSummaryText}
            </div>
          )}
        </div>
      )}

      {/* Printable Report Table */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
        <div className="no-print px-6 py-4 border-b border-[#DDD0B1] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                {reportMode === 'monthly_periodic' && selectedMonthGroup
                  ? `Bảng tổng hợp kết quả định kỳ ${selectedMonthGroup.monthLabel}`
                  : 'Bảng tổng hợp kết quả chi tiết theo 5 nhóm tiêu chuẩn'}
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                {reportMode === 'monthly_periodic'
                  ? selectedMonthGroup
                    ? `Bao gồm đầy đủ ${selectedMonthGroup.rounds.length} lần kiểm tra trong ${selectedMonthGroup.monthLabel} · Phạm vi: ${activeScopeLabel}`
                    : 'Chưa có đợt kiểm tra định kỳ nào'
                  : selectedSession
                    ? `${selectedSession.title} · ${formatDateVi(selectedSession.date)} · ${activeScopeLabel} · Bấm tên quân nhân để mở hồ sơ & Radar`
                    : 'Chưa chọn đợt'}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#6B4E3D]">
              Hiển thị{' '}
              <strong className="text-[#3A1B12]">
                {reportMode === 'monthly_periodic'
                  ? filteredMonthlyRows.length
                  : filteredSessionRows.length}
              </strong>
              /{reportSoldiers.length} quân nhân · {visibleExercises.length}/{data.exercises.length} nội dung
            </span>
          </div>

          {/* Search, Grade Filter & Sort Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#856A56] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Tìm họ tên, mã QN, cấp bậc..."
                  className="pl-8 pr-7 py-1.5 text-xs bg-[#FFFDF8] border border-[#DDD0B1] rounded w-56 sm:w-64 focus:outline-none focus:border-[#7C1D1B]"
                />
                {tableSearch && (
                  <button
                    type="button"
                    onClick={() => setTableSearch('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#856A56] hover:text-[#3A1B12] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={tableSort}
                onChange={(e) => setTableSort(e.target.value as TableSortKey)}
                className="px-2.5 py-1.5 text-xs bg-[#FFFDF8] border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
              >
                <option value="default">Sắp xếp: Theo đơn vị</option>
                <option value="score_desc">ĐTB: Cao → Thấp</option>
                <option value="score_asc">ĐTB: Thấp → Cao</option>
                <option value="name_asc">Họ tên: A → Z</option>
              </select>

              {hasActiveTableFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setTableSearch('');
                    setTableGradeFilter('all');
                    setTableSort('default');
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#7C1D1B] hover:underline cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>

            {/* Grade Quick Filter */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  {id: 'all', label: `Tất cả (${reportSoldiers.length})`},
                  {id: 'gioi', label: `Giỏi (${kpiSummary.gioi})`},
                  {id: 'kha', label: `Khá (${kpiSummary.kha})`},
                  {id: 'dat', label: `Đạt (${kpiSummary.dat})`},
                  {id: 'khong_dat', label: `Không đạt (${kpiSummary.khongDat})`},
                  {id: 'other', label: `Miễn/Chưa (${kpiSummary.mien + kpiSummary.chuaNhap})`},
                ] as Array<{id: TableGradeFilter; label: string}>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTableGradeFilter(opt.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                    tableGradeFilter === opt.id
                      ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                      : 'bg-[#FFFDF8] text-[#4A2F24] border-[#DDD0B1] hover:bg-[#F4ECD8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tiêu chuẩn Category Quick Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                  : 'bg-[#FFFDF8] text-[#4A2F24] border-[#DDD0B1] hover:bg-[#F4ECD8]'
              }`}
            >
              Tất cả ({data.exercises.length})
            </button>
            {exerciseCategories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => setCategoryFilter(cat.name)}
                className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                  categoryFilter === cat.name
                    ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                    : 'bg-[#FFFDF8] text-[#4A2F24] border-[#DDD0B1] hover:bg-[#F4ECD8]'
                }`}
              >
                {cat.name} ({cat.count})
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {reportMode === 'monthly_periodic' ? (
            selectedMonthGroup ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  {/* Row 1: Fixed 5 columns (rowSpan 3) + Nhóm tiêu chuẩn (colSpan = exercises * rounds) + Tổng kết tháng */}
                  <tr className="bg-[#7C1D1B] text-white text-xs font-semibold">
                    <th rowSpan={3} className="py-2.5 px-3 text-center border-r border-white/20">
                      TT
                    </th>
                    <th rowSpan={3} className="py-2.5 px-3 border-r border-white/20 min-w-[150px]">
                      Họ và tên
                    </th>
                    <th rowSpan={3} className="py-2.5 px-3 border-r border-white/20 whitespace-nowrap">
                      Cấp bậc
                    </th>
                    <th rowSpan={3} className="py-2.5 px-3 border-r border-white/20 min-w-[120px]">
                      Chức vụ
                    </th>
                    <th rowSpan={3} className="py-2.5 px-3 border-r border-white/20 min-w-[140px]">
                      Đơn vị
                    </th>
                    {visibleCategoryGroups.map((grp, gIdx) => (
                      <th
                        key={`${grp.category}-${gIdx}`}
                        colSpan={grp.items.length * selectedMonthGroup.rounds.length}
                        className={`py-2 px-3 text-center border-r border-b border-white/25 whitespace-nowrap ${
                          gIdx % 2 === 0 ? 'bg-[#5B1312]' : 'bg-[#7C1D1B]'
                        }`}
                      >
                        {grp.category}
                      </th>
                    ))}
                    <th rowSpan={3} className="py-2.5 px-3 text-center whitespace-nowrap">
                      Tổng kết tháng
                    </th>
                  </tr>
                  {/* Row 2: Tên nội dung kiểm tra (colSpan = rounds.length) */}
                  <tr className="bg-[#F4ECD8] text-xs font-semibold text-[#3A1B12]">
                    {visibleCategoryGroups.map((grp, gIdx) =>
                      grp.items.map((ex) => (
                        <th
                          key={ex.id}
                          colSpan={selectedMonthGroup.rounds.length}
                          className={`py-2 px-2.5 text-center whitespace-nowrap border-r border-b border-[#D5C5A3] ${
                            gIdx % 2 === 1 ? 'bg-[#EDE2C6]' : ''
                          }`}
                        >
                          {ex.name}
                        </th>
                      ))
                    )}
                  </tr>
                  {/* Row 3: Lần 1, Lần 2, ... under each exercise */}
                  <tr className="bg-[#FBF7EC] border-b border-[#DDD0B1] text-[11px] font-semibold text-[#6B4E3D]">
                    {visibleCategoryGroups.map((grp, gIdx) =>
                      grp.items.map((ex) =>
                        selectedMonthGroup.rounds.map((r) => (
                          <th
                            key={`${ex.id}-${r.session.id}`}
                            title={`${r.shortLabel} — ${r.dateVi}`}
                            className={`py-1.5 px-2 text-center whitespace-nowrap border-r border-[#E6DAC0] ${
                              gIdx % 2 === 1 ? 'bg-[#F5EEDB]' : ''
                            }`}
                          >
                            Lần {r.roundNumber}
                          </th>
                        ))
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-xs">
                  {filteredMonthlyRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6 + visibleExercises.length * selectedMonthGroup.rounds.length}
                        className="py-8 px-4 text-center text-xs text-[#6B4E3D]"
                      >
                        Không có quân nhân nào khớp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredMonthlyRows.map(({soldier, perRound, latestGraded}, idx) => (
                      <tr key={soldier.id} className="hover:bg-[#FBF7EC]">
                        <td className="py-2 px-3 text-center font-mono tabular-nums text-[#6B4E3D] border-r border-[#F0E6CE]">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-medium text-[#3A1B12] whitespace-nowrap border-r border-[#F0E6CE]">
                          <button
                            type="button"
                            onClick={() => onSelectSoldier(soldier)}
                            className="text-left font-medium text-[#3A1B12] hover:text-[#7C1D1B] hover:underline cursor-pointer"
                            title="Bấm để xem hồ sơ chi tiết & Biểu đồ Radar"
                          >
                            {soldier.fullName}
                          </button>
                        </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap border-r border-[#F0E6CE]">
                        {soldier.rank}
                      </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap border-r border-[#F0E6CE]">
                        {soldier.position || '—'}
                      </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap border-r border-[#DDD0B1]">
                        {unitMap.get(soldier.companyId)}
                        {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                      </td>
                      {visibleCategoryGroups.map((grp, gIdx) =>
                        grp.items.map((ex) =>
                          perRound.map(({round, byEx}) => {
                            const r = byEx.get(ex.id);
                            const cellGrade = r ? r.grade : 'chua_nhap';
                            return (
                              <td
                                key={`${ex.id}-${round.session.id}`}
                                className={`py-2 px-2 text-center font-mono tabular-nums border-r border-[#F0E6CE] whitespace-nowrap ${
                                  gIdx % 2 === 1 && cellGrade !== 'khong_dat' ? 'bg-[#FFFBF0]' : ''
                                } ${CELL_GRADE_TEXT[cellGrade]}`}
                                title={
                                  r
                                    ? `${ex.name} (Lần ${round.roundNumber} - ${round.dateVi}): ${r.displayValue || '—'} (${GRADE_LABELS[r.grade]})`
                                    : `${ex.name} (Lần ${round.roundNumber} - ${round.dateVi}): Chưa nhập`
                                }
                              >
                                {!r ? '—' : r.isExempt ? 'Miễn' : r.displayValue || '—'}
                              </td>
                            );
                          })
                        )
                      )}
                        <td className={`py-2 px-3 text-center whitespace-nowrap ${GRADE_STYLE[latestGraded]}`}>
                          {GRADE_LABELS[latestGraded]}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <div className="p-10 text-center text-sm text-[#6B4E3D]">
                Chưa có đợt kiểm tra định kỳ nào để tổng hợp theo tháng.
              </div>
            )
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#7C1D1B] text-white text-xs font-semibold">
                  <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-white/20">
                    TT
                  </th>
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 min-w-[150px]">
                    Họ và tên
                  </th>
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 whitespace-nowrap">
                    Cấp bậc
                  </th>
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 min-w-[120px]">
                    Chức vụ
                  </th>
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 min-w-[140px]">
                    Đơn vị
                  </th>
                  {visibleCategoryGroups.map((grp, gIdx) => (
                    <th
                      key={`${grp.category}-${gIdx}`}
                      colSpan={grp.items.length}
                      className={`py-2 px-2.5 text-center border-r border-b border-white/25 whitespace-nowrap ${
                        gIdx % 2 === 0 ? 'bg-[#5B1312]' : 'bg-[#7C1D1B]'
                      }`}
                    >
                      {grp.category}
                    </th>
                  ))}
                  <th rowSpan={2} className="py-2.5 px-3 text-center whitespace-nowrap">
                    Xếp loại chung
                  </th>
                </tr>
                <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-[11px] font-semibold text-[#6B4E3D]">
                  {visibleCategoryGroups.map((grp, gIdx) =>
                    grp.items.map((ex) => (
                      <th
                        key={ex.id}
                        className={`py-2 px-2.5 text-center whitespace-nowrap border-r border-[#E6DAC0] ${
                          gIdx % 2 === 1 ? 'bg-[#EDE2C6]' : ''
                        }`}
                      >
                        {ex.name}
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE4CE] text-xs">
                {filteredSessionRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6 + visibleExercises.length}
                      className="py-8 px-4 text-center text-xs text-[#6B4E3D]"
                    >
                      Không có quân nhân nào khớp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredSessionRows.map(({soldier, byEx, overall}, idx) => (
                    <tr key={soldier.id} className="hover:bg-[#FBF7EC]">
                      <td className="py-2 px-3 text-center font-mono tabular-nums text-[#6B4E3D] border-r border-[#F0E6CE]">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#3A1B12] whitespace-nowrap border-r border-[#F0E6CE]">
                        <button
                          type="button"
                          onClick={() => onSelectSoldier(soldier)}
                          className="text-left font-medium text-[#3A1B12] hover:text-[#7C1D1B] hover:underline cursor-pointer"
                          title="Bấm để xem hồ sơ chi tiết & Biểu đồ Radar"
                        >
                          {soldier.fullName}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap border-r border-[#F0E6CE]">
                        {soldier.rank}
                      </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap border-r border-[#F0E6CE]">
                        {soldier.position || '—'}
                      </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap border-r border-[#DDD0B1]">
                        {unitMap.get(soldier.companyId)}
                        {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                      </td>
                      {visibleCategoryGroups.flatMap((grp) => grp.items).map((ex) => {
                        const r = byEx.get(ex.id);
                        const cellGrade = r ? r.grade : 'chua_nhap';
                        return (
                          <td
                            key={ex.id}
                            className={`py-2 px-2.5 text-center font-mono tabular-nums border-r border-[#F0E6CE] whitespace-nowrap ${CELL_GRADE_TEXT[cellGrade]}`}
                            title={r ? `${ex.name}: ${r.displayValue || '—'} (${GRADE_LABELS[r.grade]})` : undefined}
                          >
                            {r ? (r.isExempt ? 'Miễn' : r.displayValue || '—') : '—'}
                          </td>
                        );
                      })}
                      <td className={`py-2 px-3 text-center whitespace-nowrap ${GRADE_STYLE[overall.grade]}`}>
                        {GRADE_LABELS[overall.grade]}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Print Signature Footer */}
      <div className="print-only mt-8">
        <div className="grid grid-cols-2 text-center text-xs">
          <div>
            <div className="font-bold uppercase">NGƯỜI LẬP BIỂU / CÁN BỘ HUẤN LUYỆN</div>
            <div className="italic mt-1">(Ký, ghi rõ họ tên)</div>
          </div>
          <div>
            <div className="font-bold uppercase">CHỈ HUY ĐƠN VỊ PHÊ DUYỆT</div>
            <div className="italic mt-1">(Ký tên, đóng dấu)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
