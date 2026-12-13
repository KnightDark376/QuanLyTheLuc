import React, {useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, X} from 'lucide-react';
import {api} from '../lib/api.ts';
import {
  downloadRosterTemplateExcel,
  parseRosterImportFile,
  type ParsedImportRow,
} from '../lib/importRosterExcel.ts';
import type {AuthUser, BulkSoldierInput, Soldier, Unit} from '../shared/types.ts';

interface BulkRosterImportModalProps {
  units: Unit[];
  existingSoldiers: Soldier[];
  currentUser: AuthUser;
  onClose: () => void;
  onImported: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const BulkRosterImportModal: React.FC<BulkRosterImportModalProps> = ({
  units,
  existingSoldiers,
  currentUser,
  onClose,
  onImported,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [rows, setRows] = useState<ParsedImportRow[]>([]);
  const [validPayloads, setValidPayloads] = useState<BulkSoldierInput[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const restrictedCompanyId =
    currentUser.role === 'officer' && currentUser.companyId ? currentUser.companyId : null;

  const handleDownloadTemplate = async () => {
    try {
      await downloadRosterTemplateExcel(units);
      onToast('Đã tải file mẫu Mau_Nhap_Quan_Nhan_TSQCB.xlsx');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tạo file mẫu');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setFileName(file.name);
    try {
      const parsed = await parseRosterImportFile(
        file,
        existingSoldiers,
        units,
        restrictedCompanyId
      );
      setRows(parsed.rows);
      setValidPayloads(parsed.validPayloads);
    } catch (err) {
      setRows([]);
      setValidPayloads([]);
      setParseError(err instanceof Error ? err.message : 'Không đọc được file Excel/CSV.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCommitImport = async () => {
    if (validPayloads.length === 0) return;
    setImporting(true);
    setParseError(null);
    try {
      const res = await api.bulkCreateSoldiers(validPayloads);
      const skipNote = res.skippedCount > 0 ? ` (bỏ qua ${res.skippedCount} dòng trùng/lỗi)` : '';
      onToast(`Đã nhập hàng loạt ${res.insertedCount} quân nhân mới từ file ${fileName}${skipNote}`);
      await onImported();
      onClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Nhập danh sách thất bại.');
    } finally {
      setImporting(false);
    }
  };

  const errorCount = rows.filter((r) => r.error !== null).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50">
      <div className="bg-white border border-[#DDD0B1] rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DDD0B1] flex items-center justify-between gap-3 bg-[#FBF6E8]">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-[#1F6B3B] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-[#3A1B12] truncate">
                Nhập danh sách quân nhân hàng loạt (Excel / CSV)
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                Hỗ trợ tối đa 500 quân nhân mỗi lần tải lên · Kiểm tra trùng mã & đơn vị trước khi lưu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 text-[#6B4E3D] hover:text-[#3A1B12] hover:bg-[#EDE4CE] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#FFFDF8] border border-[#DDD0B1] rounded-lg p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#3A1B12]">Bước 1: Tải file mẫu chuẩn</p>
                <p className="text-[11px] text-[#6B4E3D] mt-0.5">
                  Định dạng sẵn 12 cột khớp cơ cấu Đại đội / Trung đội hiện tại.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#C9B37E] hover:bg-[#F4ECD8] text-[#3A1B12] text-xs font-semibold rounded shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#1F6B3B]" />
                Tải file mẫu
              </button>
            </div>

            <div className="bg-[#FFFDF8] border border-[#DDD0B1] rounded-lg p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#3A1B12]">Bước 2: Chọn file .xlsx hoặc .csv</p>
                <p className="text-[11px] text-[#6B4E3D] mt-0.5 truncate">
                  {fileName ? `Đã chọn: ${fileName}` : 'Hệ thống sẽ kiểm tra trước khi ghi vào CSDL.'}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-xs font-semibold rounded shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Chọn file
              </button>
            </div>
          </div>

          {parseError && (
            <div className="flex items-start gap-2 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FBF6E8] border border-[#E2D4B4] rounded px-3.5 py-2 font-mono tabular-nums">
                <span>
                  Tổng số dòng đọc được: <strong className="text-[#3A1B12]">{rows.length}</strong>
                </span>
                <div className="flex items-center gap-4">
                  <span className="text-[#1F6B3B] font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Hợp lệ: {validPayloads.length}
                  </span>
                  <span
                    className={`font-semibold inline-flex items-center gap-1 ${
                      errorCount > 0 ? 'text-[#B91C1C]' : 'text-[#6B4E3D]'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Lỗi bỏ qua: {errorCount}
                  </span>
                </div>
              </div>

              <div className="border border-[#DDD0B1] rounded-lg overflow-hidden">
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#F4ECD8] border-b border-[#DDD0B1] text-[#6B4E3D]">
                      <tr>
                        <th className="py-2 px-2.5">Dòng</th>
                        <th className="py-2 px-2.5">Mã QN</th>
                        <th className="py-2 px-2.5">Họ và tên</th>
                        <th className="py-2 px-2.5">Cấp bậc</th>
                        <th className="py-2 px-2.5">Ngày sinh</th>
                        <th className="py-2 px-2.5">Đơn vị</th>
                        <th className="py-2 px-2.5">Trạng thái kiểm tra</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE4CE]">
                      {rows.map((r) => (
                        <tr
                          key={r.rowNumber}
                          className={r.error ? 'bg-[#FEF2F2]/70' : 'bg-white'}
                        >
                          <td className="py-2 px-2.5 font-mono tabular-nums text-[#6B4E3D]">
                            {r.rowNumber}
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums font-medium text-[#3A1B12]">
                            {r.code || '—'}
                          </td>
                          <td className="py-2 px-2.5 font-medium text-[#3A1B12]">
                            {r.fullName || '—'}
                          </td>
                          <td className="py-2 px-2.5 text-[#4A2F24]">{r.rank}</td>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-[#4A2F24]">
                            {r.birthDate}
                          </td>
                          <td className="py-2 px-2.5 text-[#4A2F24]">
                            {r.companyName}
                            {r.platoonName && r.platoonName !== '—' ? ` / ${r.platoonName}` : ''}
                          </td>
                          <td className="py-2 px-2.5">
                            {r.error ? (
                              <span className="text-[#B91C1C] font-medium">{r.error}</span>
                            ) : (
                              <span className="text-[#1F6B3B] font-semibold">Sẵn sàng nhập</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#DDD0B1] bg-[#FFFDF8] flex items-center justify-between gap-3">
          <p className="text-xs text-[#6B4E3D]">
            {errorCount > 0
              ? 'Các dòng lỗi sẽ tự động bị bỏ qua; chỉ những dòng hợp lệ mới được lưu.'
              : 'Dữ liệu sau khi nhập sẽ tự động đồng bộ tới mọi máy trong mạng LAN.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] text-[#3A1B12] rounded cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={importing || validPayloads.length === 0}
              onClick={handleCommitImport}
              className="px-4 py-2 text-xs font-semibold bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-45 text-white rounded cursor-pointer"
            >
              {importing
                ? 'Đang lưu...'
                : `Nhập ${validPayloads.length} quân nhân hợp lệ`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
