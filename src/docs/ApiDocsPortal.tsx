import React, { useMemo, useState } from 'react';
import {
  API_ENDPOINTS,
  ApiEndpointDoc,
  ERROR_CODES,
  generateApiMarkdown,
  generateOpenApiJson,
} from '../data/apiSpecs.ts';
import { downloadTextFile } from '../lib/format.ts';
import { Copy, Download, Play, Search } from 'lucide-react';

const METHOD_COLOR: Record<ApiEndpointDoc['method'], string> = {
  GET: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  POST: 'text-blue-700 bg-blue-50 border-blue-200',
  PUT: 'text-amber-700 bg-amber-50 border-amber-200',
};

export const ApiDocsPortal: React.FC = () => {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string>(API_ENDPOINTS[0].id);
  const [tab, setTab] = useState<'endpoints' | 'errors'>('endpoints');

  // Live Try-It-Out state (in-memory demo user bearer token)
  const [demoBearer, setDemoBearer] = useState('');
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResult, setTryResult] = useState<{ status: number; ms: number; body: string } | null>(null);
  const [copyMsg, setCopyMsg] = useState('');

  const groups = useMemo(() => {
    return Array.from(new Set(API_ENDPOINTS.map((e) => e.group)));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return API_ENDPOINTS.filter((ep) => {
      if (groupFilter !== 'all' && ep.group !== groupFilter) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q)
      );
    });
  }, [query, groupFilter]);

  const active = filtered.find((e) => e.id === selectedId) || filtered[0] || null;

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    setCopyMsg(`已复制${label}`);
    setTimeout(() => setCopyMsg(''), 2000);
  };

  const ensureDemoToken = async (): Promise<string> => {
    if (demoBearer) return demoBearer;
    const res = await fetch('/v1/auth/demo-session', { method: 'POST' });
    const json = await res.json();
    if (json.code === 0 && json.data?.access_token) {
      setDemoBearer(json.data.access_token);
      return json.data.access_token;
    }
    return '';
  };

  const handleTryItOut = async (ep: ApiEndpointDoc) => {
    if (!ep.defaultTryPath) return;
    setTryLoading(true);
    const start = performance.now();
    try {
      const headers: Record<string, string> = {};
      if (ep.auth === 'Bearer 用户令牌') {
        const tok = await ensureDemoToken();
        if (tok) headers.Authorization = `Bearer ${tok}`;
      }
      const res = await fetch(ep.defaultTryPath, { headers });
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain text
      }
      setTryResult({ status: res.status, ms: Math.round(performance.now() - start), body: pretty });
    } catch {
      setTryResult({ status: 0, ms: Math.round(performance.now() - start), body: '请求失败，请确认服务已启动' });
    } finally {
      setTryLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#F5F7FA] p-6">
      <div className="max-w-[1320px] mx-auto space-y-5">
        {/* Header & Export */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">GeoFace SaaS 云端 API 接口文档</h1>
            <p className="text-xs text-slate-500 mt-1">
              统一信封 <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">{'{code, message, data, request_id}'}</code> · 用户端 <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">/v1/*</code> 与管理端 <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">/admin/api/*</code> 路径、鉴权、限流彻底隔离。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile('geoface-openapi-3.1.json', generateOpenApiJson(), 'application/json')}
              className="h-9 px-3.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> 导出 OpenAPI 3.1
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('geoface-api-docs-v1.md', generateApiMarkdown(), 'text/markdown;charset=utf-8')}
              className="h-9 px-3.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> 导出 Markdown
            </button>
          </div>
        </div>

        {/* Tab & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('endpoints')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${tab === 'endpoints' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              接口清单（{API_ENDPOINTS.length}）
            </button>
            <button
              type="button"
              onClick={() => setTab('errors')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${tab === 'errors' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              错误码字典（{ERROR_CODES.length}）
            </button>
          </div>

          {tab === 'endpoints' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索路径或说明..."
                  className="h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg w-60"
                />
              </div>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">全部分组</option>
                {groups.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {tab === 'errors' ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-5 font-medium">业务码</th>
                  <th className="py-3 px-4 font-medium">HTTP</th>
                  <th className="py-3 px-4 font-medium">标识</th>
                  <th className="py-3 px-5 font-medium">含义与前端处理建议</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ERROR_CODES.map((ec) => (
                  <tr key={ec.code}>
                    <td className="py-3 px-5 font-mono font-semibold text-slate-900 tabular-nums">{ec.code}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">{ec.http}</td>
                    <td className="py-3 px-4 font-mono text-slate-700">{ec.name}</td>
                    <td className="py-3 px-5 text-slate-700">{ec.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Endpoint list */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[680px] flex flex-col">
              <div className="overflow-y-auto divide-y divide-slate-100">
                {filtered.map((ep) => {
                  const isSel = active?.id === ep.id;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ep.id);
                        setTryResult(null);
                      }}
                      className={`w-full text-left px-4 py-3 transition-colors ${isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${METHOD_COLOR[ep.method]}`}>
                          {ep.method}
                        </span>
                        <span className="font-mono text-xs text-slate-900 truncate">{ep.path}</span>
                      </div>
                      <div className="text-xs text-slate-600 truncate">{ep.summary}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {ep.group} · {ep.auth}
                        {ep.idempotent && ' · 需 Idempotency-Key'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detail & Try-It-Out */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              {!active ? (
                <div className="text-sm text-slate-400 py-16 text-center">无匹配接口</div>
              ) : (
                <>
                  <div className="border-b border-slate-200 pb-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`font-mono text-xs font-semibold px-2 py-0.5 rounded border ${METHOD_COLOR[active.method]}`}>
                          {active.method}
                        </span>
                        <code className="font-mono text-sm font-semibold text-slate-900">{active.path}</code>
                      </div>
                      {copyMsg && <span className="text-xs text-emerald-700 font-medium">{copyMsg}</span>}
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{active.summary}</h2>
                    <p className="text-xs text-slate-600 leading-relaxed">{active.description}</p>
                    <div className="text-[11px] text-slate-500">
                      分组：{active.group} · 鉴权：{active.auth}
                      {active.idempotent && ' · 幂等保护：强制 Idempotency-Key'}
                    </div>
                  </div>

                  {active.headers && active.headers.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-900">必选 / 推荐请求头</div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
                        {active.headers.map((h) => (
                          <div key={h.name} className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-slate-900">
                              {h.name}{h.required && <span className="text-red-600 ml-0.5">*</span>}
                            </span>
                            <span className="text-slate-500">{h.note}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {active.requestExample && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">请求示例 (JSON)</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(active.requestExample!, '请求示例')}
                          className="text-[11px] text-blue-700 hover:underline flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> 复制
                        </button>
                      </div>
                      <pre className="bg-[#0F172A] text-slate-100 p-4 rounded-lg text-xs font-mono overflow-x-auto">
                        {active.requestExample}
                      </pre>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">响应示例 (JSON)</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(active.responseExample, '响应示例')}
                        className="text-[11px] text-blue-700 hover:underline flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> 复制
                      </button>
                    </div>
                    <pre className="bg-[#0F172A] text-slate-100 p-4 rounded-lg text-xs font-mono overflow-x-auto">
                      {active.responseExample}
                    </pre>
                  </div>

                  {active.tryable && (
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">在线试调（直连内置 Express 服务）</div>
                          <div className="text-[11px] text-slate-500">
                            {active.auth === 'Bearer 用户令牌'
                              ? '将自动在内存中申请非特权演示顾问令牌发起真实请求'
                              : '公开接口，点击即可实时探测'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={tryLoading}
                          onClick={() => handleTryItOut(active)}
                          className="h-8 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {tryLoading ? '请求中...' : '发送实时请求'}
                        </button>
                      </div>

                      {tryResult && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono tabular-nums text-slate-600">
                            HTTP {tryResult.status} · 耗时 {tryResult.ms} ms
                          </div>
                          <pre className="bg-[#122036] text-emerald-200 p-4 rounded-lg text-xs font-mono overflow-x-auto max-h-[260px]">
                            {tryResult.body}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
