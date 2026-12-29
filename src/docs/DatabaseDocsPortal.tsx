import React, { useMemo, useState } from 'react';
import {
  CONSERVATION_SQL,
  DB_TABLES,
  PG_ADMIN_DDL,
  PG_TENANT_DDL,
  SQLITE_LOCAL_DDL,
  TableDesign,
} from '../data/dbSchema.ts';
import { downloadTextFile } from '../lib/format.ts';
import { Copy, Download } from 'lucide-react';

type DbKey = TableDesign['db'];
type SqlTab = 'pg_admin' | 'pg_tenant' | 'sqlite_local' | 'conservation';

const DB_META: Record<DbKey, { label: string; engine: string; desc: string }> = {
  geoface_admin: {
    label: '平台管理库（geoface_admin）',
    engine: 'PostgreSQL 14+',
    desc: '独立管理库：保存唯一管理员、租户库注册表、平台级 Goodimg Token 密文与协议价、全局系统配置及跨租户只增审计。',
  },
  geoface_tenant: {
    label: '租户独立库（geoface_tenant_*）',
    engine: 'PostgreSQL 14+',
    desc: '禁止共享库，每客户一库：保存账号、设备、试用、不可变账本、充值、订阅、双价格软文单、发票与退款。',
  },
  local_geoface_sqlite: {
    label: '桌面 GEO 业务库（geoface.db）',
    engine: 'SQLite (WAL)',
    desc: '仅存用户本地：项目、品牌事实库、题库与快照、API/网页双账本样本、人工纠偏与工单；离线可用，迁移前自动备份。',
  },
  local_cache_sqlite: {
    label: '桌面只读缓存（cache.db）',
    engine: 'SQLite (Read-Only Cache)',
    desc: '缓存云端返回的权益、余额与订单快照，必带 synced_at 时间戳；离线只读并标注可能过期，严禁作为扣款依据。',
  },
};

export const DatabaseDocsPortal: React.FC = () => {
  const [activeDb, setActiveDb] = useState<DbKey>('geoface_tenant');
  const [selectedTableName, setSelectedTableName] = useState<string>('wallet_ledger');
  const [sqlTab, setSqlTab] = useState<SqlTab>('pg_tenant');
  const [copyMsg, setCopyMsg] = useState('');

  const dbTables = useMemo(() => DB_TABLES.filter((t) => t.db === activeDb), [activeDb]);
  const selectedTable = dbTables.find((t) => t.name === selectedTableName) || dbTables[0];

  const sqlMap: Record<SqlTab, { label: string; filename: string; content: string }> = {
    pg_admin: { label: 'PG 管理库 DDL', filename: 'geoface_admin_pg.sql', content: PG_ADMIN_DDL },
    pg_tenant: { label: 'PG 租户库 DDL', filename: 'geoface_tenant_pg.sql', content: PG_TENANT_DDL },
    sqlite_local: { label: '本地 SQLite 迁移', filename: 'geoface_local_sqlite.sql', content: SQLITE_LOCAL_DDL },
    conservation: { label: '守恒校验 SQL', filename: 'geoface_conservation_check.sql', content: CONSERVATION_SQL },
  };

  const currentSql = sqlMap[sqlTab];

  const handleDownloadFullBundle = () => {
    const merged = [
      '-- GeoFace SaaS 全量数据库设计 DDL 合集 (v1.0)',
      '',
      PG_ADMIN_DDL,
      '',
      PG_TENANT_DDL,
      '',
      SQLITE_LOCAL_DDL,
      '',
      CONSERVATION_SQL,
    ].join('\n');
    downloadTextFile('geoface-database-schema-v1.sql', merged, 'text/sql;charset=utf-8');
  };

  const handleCopySql = () => {
    navigator.clipboard?.writeText(currentSql.content);
    setCopyMsg('已复制 SQL 脚本');
    setTimeout(() => setCopyMsg(''), 2000);
  };

  // Build SVG lines between related tables inside active ER view
  const erEdges = useMemo(() => {
    const edges: { from: TableDesign; to: TableDesign; label: string }[] = [];
    dbTables.forEach((t) => {
      t.relations?.forEach((rel) => {
        const target = dbTables.find((x) => x.name === rel.to);
        if (target) edges.push({ from: t, to: target, label: rel.label });
      });
    });
    return edges;
  }, [dbTables]);

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F5F7FA] p-6">
      <div className="max-w-[1320px] mx-auto space-y-5">
        {/* Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">GeoFace SaaS 双库数据库设计方案</h1>
            <p className="text-xs text-slate-500 mt-1">
              云端 PostgreSQL 独立库（禁止共享库，BIGINT 分单位，账本触发器禁止改删） + 桌面端本地 SQLite（GEO 离线业务与只读缓存分离）。
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadFullBundle}
            className="h-9 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> 下载全量 DDL 合集 (.sql)
          </button>
        </div>

        {/* Database Selector */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {(Object.keys(DB_META) as DbKey[]).map((key) => {
            const meta = DB_META[key];
            const active = activeDb === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveDb(key);
                  const first = DB_TABLES.find((t) => t.db === key);
                  if (first) setSelectedTableName(first.name);
                  if (key === 'geoface_admin') setSqlTab('pg_admin');
                  else if (key === 'geoface_tenant') setSqlTab('pg_tenant');
                  else setSqlTab('sqlite_local');
                }}
                className={`text-left p-4 rounded-xl border transition-colors ${
                  active ? 'bg-white border-blue-700 shadow-sm' : 'bg-white/70 border-slate-200 hover:bg-white'
                }`}
              >
                <div className="text-[11px] font-mono text-slate-400">{meta.engine}</div>
                <div className="text-xs font-bold text-slate-900 mt-1">{meta.label}</div>
                <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">{meta.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Interactive ER Canvas + Field Dictionary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">实体关系图谱（点击表查看字段字典）</h2>
              <span className="text-[11px] text-slate-400">{DB_META[activeDb].label}</span>
            </div>

            <div className="relative min-w-[780px] h-[540px] bg-[#F8FAFC] border border-slate-100 rounded-lg">
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                {erEdges.map((edge, idx) => {
                  const x1 = edge.from.x + 110;
                  const y1 = edge.from.y + 62;
                  const x2 = edge.to.x + 110;
                  const y2 = edge.to.y + 62;
                  return (
                    <g key={idx}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 3" />
                      <rect x={(x1 + x2) / 2 - 16} y={(y1 + y2) / 2 - 9} width={32} height={18} rx={4} fill="#ffffff" stroke="#cbd5e1" />
                      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 4} textAnchor="middle" fontSize={10} fill="#475569" fontFamily="JetBrains Mono, monospace">
                        {edge.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {dbTables.map((t) => {
                const isSel = selectedTable?.name === t.name;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setSelectedTableName(t.name)}
                    style={{ left: t.x, top: t.y }}
                    className={`absolute w-[220px] text-left rounded-lg border transition-all ${
                      isSel
                        ? 'bg-white border-blue-700 ring-2 ring-blue-600/15 z-10'
                        : 'bg-white border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className={`px-3 py-1.5 border-b text-xs font-mono font-semibold truncate rounded-t-lg ${isSel ? 'bg-blue-50 border-blue-200 text-blue-900' : 'bg-slate-50 border-slate-100 text-slate-900'}`}>
                      {t.name}
                    </div>
                    <div className="px-3 py-2 space-y-1">
                      <div className="text-[11px] font-medium text-slate-700">{t.title}</div>
                      {t.columns.slice(0, 3).map((c) => (
                        <div key={c.name} className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                          <span className="truncate">{c.name}</span>
                          <span className="text-slate-400 ml-1 shrink-0">{c.type}</span>
                        </div>
                      ))}
                      {t.columns.length > 3 && (
                        <div className="text-[10px] text-slate-400">+{t.columns.length - 3} 个字段...</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Field dictionary inspector */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
            {selectedTable && (
              <>
                <div className="border-b border-slate-200 pb-3 mb-4">
                  <div className="font-mono text-sm font-bold text-slate-900">{selectedTable.name}</div>
                  <div className="text-xs font-medium text-slate-700 mt-0.5">{selectedTable.title}</div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{selectedTable.purpose}</p>
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 mt-2.5">
                    关键约束：{selectedTable.keyConstraints}
                  </div>
                </div>

                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-2 font-medium">字段</th>
                        <th className="py-2 px-2 font-medium">类型</th>
                        <th className="py-2 px-2 font-medium">约束</th>
                        <th className="py-2 pl-2 font-medium">说明</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedTable.columns.map((c) => (
                        <tr key={c.name}>
                          <td className="py-2 pr-2 font-mono text-slate-900 font-medium whitespace-nowrap">{c.name}</td>
                          <td className="py-2 px-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">{c.type}</td>
                          <td className="py-2 px-2 font-mono text-[10px] text-blue-700">{c.constraint}</td>
                          <td className="py-2 pl-2 text-slate-600">{c.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* DDL Viewer */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(Object.keys(sqlMap) as SqlTab[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSqlTab(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    sqlTab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {sqlMap[k].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {copyMsg && <span className="text-xs text-emerald-700 font-medium">{copyMsg}</span>}
              <button
                type="button"
                onClick={handleCopySql}
                className="h-8 px-3 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> 复制 SQL
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(currentSql.filename, currentSql.content, 'text/sql;charset=utf-8')}
                className="h-8 px-3 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> 下载 {currentSql.filename}
              </button>
            </div>
          </div>

          <pre className="bg-[#0F172A] text-slate-100 p-5 rounded-lg text-xs font-mono leading-relaxed overflow-x-auto max-h-[420px]">
            {currentSql.content}
          </pre>
        </div>
      </div>
    </div>
  );
};
