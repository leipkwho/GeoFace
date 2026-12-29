import React, { useMemo, useState } from 'react';
import { generateManualMarkdown, MANUAL_SECTIONS } from '../data/manualContent.ts';
import { downloadTextFile } from '../lib/format.ts';
import { Download, Printer, Search } from 'lucide-react';

interface ManualPortalProps {
  /** 'desktop' keeps strict client isolation (no admin instructions inside Desktop Client) */
  scope?: 'all' | 'desktop';
}

export const ManualPortal: React.FC<ManualPortalProps> = ({ scope = 'all' }) => {
  const [query, setQuery] = useState('');
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'desktop' | 'admin'>('all');

  const scopedSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MANUAL_SECTIONS.filter((sec) => {
      if (scope === 'desktop' && sec.audience === 'admin') return false;
      if (scope === 'all' && audienceFilter !== 'all' && sec.audience !== 'shared' && sec.audience !== audienceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.summary.toLowerCase().includes(q) ||
        sec.chapter.toLowerCase().includes(q) ||
        sec.steps.some((st) => st.heading.toLowerCase().includes(q) || st.body.toLowerCase().includes(q))
      );
    });
  }, [scope, query, audienceFilter]);

  const handleDownload = () => {
    downloadTextFile(
      scope === 'desktop' ? 'geoface-desktop-manual-v1.md' : 'geoface-saas-manual-v1.md',
      generateManualMarkdown(scope),
      'text/markdown;charset=utf-8'
    );
  };

  const scrollTo = (id: string) => {
    const el = document.getElementById(`manual-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className={scope === 'desktop' ? 'space-y-5 animate-panel-in' : 'min-h-[calc(100vh-48px)] bg-[#F5F7FA] p-6'}>
      <div className={scope === 'desktop' ? 'space-y-5' : 'max-w-[1200px] mx-auto space-y-5'}>
        {/* Header card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {scope === 'desktop' ? 'GeoFace 桌面客户端使用手册' : 'GeoFace SaaS 全平台操作手册'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {scope === 'desktop'
                ? '涵盖 BYOK 引擎配置、事实库、题库扩词、双账本采样、人工纠偏、诊断工单与报告导出的分步指引。'
                : '涵盖桌面客户端使用、独立管理后台初始化、多租户财务对账、发票红冲与常见问题排查。'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="h-9 px-3.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> 导出 Markdown 手册
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" /> 打印
            </button>
          </div>
        </div>

        {/* Search & Audience filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {scope === 'all' ? (
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {([
                ['all', '全部章节'],
                ['desktop', '桌面客户端篇'],
                ['admin', '独立管理后台篇'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAudienceFilter(id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    audienceFilter === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">共 {scopedSections.length} 个章节</div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索操作步骤或关键字..."
              className="h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg w-64"
            />
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* TOC */}
          <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-1 lg:sticky lg:top-6">
            <div className="text-xs font-semibold text-slate-900 px-2.5 pb-2 border-b border-slate-100 mb-2">
              章节目录
            </div>
            {scopedSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollTo(sec.id)}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                {sec.title}
              </button>
            ))}
          </aside>

          {/* Sections */}
          <div className="lg:col-span-9 space-y-4">
            {scopedSections.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
                未找到匹配的操作指引，请清空搜索词重试。
              </div>
            ) : (
              scopedSections.map((sec) => (
                <article
                  key={sec.id}
                  id={`manual-${sec.id}`}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 scroll-mt-6"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-400">{sec.chapter}</div>
                    <h2 className="text-base font-bold text-slate-900 mt-1">{sec.title}</h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{sec.summary}</p>
                  </div>

                  <div className="space-y-3">
                    {sec.steps.map((st, idx) => (
                      <div key={st.heading} className="space-y-1">
                        <h3 className="text-xs font-semibold text-slate-900">
                          {idx + 1}. {st.heading}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed pl-4">{st.body}</p>
                      </div>
                    ))}
                  </div>

                  {sec.tip && (
                    <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                      <strong>提示：</strong>
                      {sec.tip}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
