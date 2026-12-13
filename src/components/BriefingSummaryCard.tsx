import React, {useState} from 'react';
import {Check, ChevronDown, ChevronUp, Copy, FileText} from 'lucide-react';
import {copyTextToClipboard} from '../lib/analyticsHelpers.ts';

interface BriefingSummaryCardProps {
  summaryText: string;
  includeInPrint: boolean;
  onToggleIncludeInPrint: (checked: boolean) => void;
  onToast: (msg: string) => void;
}

export const BriefingSummaryCard: React.FC<BriefingSummaryCardProps> = ({
  summaryText,
  includeInPrint,
  onToggleIncludeInPrint,
  onToast,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(summaryText);
    if (ok) {
      setCopied(true);
      onToast('Đã sao chép Tóm tắt Báo cáo giao ban vào bộ nhớ tạm');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      onToast('Không thể sao chép tự động — vui lòng bôi đen văn bản để sao chép.');
    }
  };

  return (
    <div className="no-print bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 bg-[#FBF6E8] border-b border-[#EDE4CE] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-[#7C1D1B] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#3A1B12] truncate">
              Tóm tắt báo cáo giao ban tự động
            </h3>
            <p className="text-[11px] text-[#6B4E3D]">
              Văn bản tổng hợp chuẩn văn phong quân đội theo phạm vi đang lọc · Dán nhanh vào Word hoặc in kèm biên bản
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-[#4A2F24] cursor-pointer select-none px-2 py-1">
            <input
              type="checkbox"
              checked={includeInPrint}
              onChange={(e) => onToggleIncludeInPrint(e.target.checked)}
              className="accent-[#7C1D1B] w-3.5 h-3.5 rounded cursor-pointer"
            />
            <span>Kèm khi in A4</span>
          </label>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Đã sao chép' : 'Sao chép báo cáo'}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] text-[#3A1B12] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Thu gọn
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Mở rộng
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 sm:p-5 bg-[#FFFDF8]">
          <pre className="whitespace-pre-wrap font-sans text-xs sm:text-[13px] leading-relaxed text-[#3A1B12] select-all">
            {summaryText}
          </pre>
        </div>
      )}
    </div>
  );
};
