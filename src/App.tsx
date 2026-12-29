import React, { useState } from 'react';
import { DesktopApp } from './desktop/DesktopApp.tsx';
import { AdminApp } from './admin/AdminApp.tsx';
import { ApiDocsPortal } from './docs/ApiDocsPortal.tsx';
import { DatabaseDocsPortal } from './docs/DatabaseDocsPortal.tsx';
import { ManualPortal } from './docs/ManualPortal.tsx';
import { generateOpenApiJson } from './data/apiSpecs.ts';
import { downloadTextFile } from './lib/format.ts';

type PortalView = 'desktop' | 'admin' | 'api' | 'database' | 'manual';

export default function App() {
  const [view, setView] = useState<PortalView>('desktop');

  const navItems: { id: PortalView; label: string }[] = [
    { id: 'desktop', label: '桌面客户端' },
    { id: 'admin', label: '独立管理后台' },
    { id: 'api', label: 'API 文档' },
    { id: 'database', label: '数据库设计' },
    { id: 'manual', label: '操作手册' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-slate-900">
      {/* Strict 3-zone preview switcher shell (external to desktop client itself) */}
      <header className="h-12 bg-white border-b border-slate-200 px-5 flex items-center justify-between gap-8 shrink-0 z-30">
        {/* Zone 1: Single wordmark element */}
        <button
          type="button"
          onClick={() => setView('desktop')}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          GeoFace SaaS
        </button>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav className="flex items-center gap-6 text-xs font-medium overflow-x-auto">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`h-12 px-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => downloadTextFile('geoface-openapi-3.1.json', generateOpenApiJson(), 'application/json')}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            导出规范
          </button>
        </div>
      </header>

      {/* Active isolated portal */}
      <div className="flex-1 min-h-0">
        {view === 'desktop' && <DesktopApp />}
        {view === 'admin' && <AdminApp />}
        {view === 'api' && <ApiDocsPortal />}
        {view === 'database' && <DatabaseDocsPortal />}
        {view === 'manual' && <ManualPortal scope="all" />}
      </div>
    </div>
  );
}
